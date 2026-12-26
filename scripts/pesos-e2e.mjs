#!/usr/bin/env node
/**
 * Actualiza los pesos de reparto de e2e (scripts/e2e-pesos.json) y unitarios (scripts/unit-pesos.json)
 * a partir de logs o informes JSON de una suite ya ejecutada, o directamente desde una corrida acabada
 * de .github/workflows/beta.yml con `--run <id>` (leyendo con gh el trabajo «plan» y cada trozo).
 *
 * Por qué existe: PESOS_E2E y PESOS se escribían a mano y un fichero nuevo contaba 9 s; tres betas se
 * cortaron por subestimar ficheros largos. Lo lanza la rutina nocturna y el commit lo hace quien lleva
 * la noche: este guion no hace push ni pide permisos nuevos al workflow.
 *
 * Reglas de seguridad:
 *   - cuenta todos los intentos (también reintentos), porque el worker los gasta igual;
 *   - un peso nunca baja a menos de la mitad de golpe (evita que una pasada rara descompense el reparto);
 *   - un registro roto, vacío, suelto, cortado o de un solo trozo no cambia nada en disco;
 *   - solo escribe si la corrida está completa: todos los trozos del plan presentes y acabados, y todos
 *     los ficheros previstos presentes;
 *   - al repetir solo trozos rojos, el intento 2 no trae los verdes del 1: por cada trozo vale su último
 *     intento acabado, y la corrida se apunta una sola vez en scripts/pesos-aplicados.json (idempotente).
 *
 * Uso:
 *   node scripts/pesos-e2e.mjs --run <id> [--repo owner/repo] [--dry-run|--seco]
 *   node scripts/pesos-e2e.mjs [registro-de-corrida.json|registro-de-corrida.log ...]
 *   node scripts/pesos-e2e.mjs --salida <e2e.json> --salida-unit <unit.json> <entradas...>
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SALIDA_E2E = path.join(root, "scripts", "e2e-pesos.json");
const SALIDA_UNIT = path.join(root, "scripts", "unit-pesos.json");

const ANSI_RE = /\x1b\[[0-9;]*[a-zA-Z]/g;
const TS_ACTIONS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z\s?/;
// Línea del reporter list de Playwright: ✓ o ✘, número opcional, ruta .spec.mjs:línea:col y duración final.
const LINEA_PW_TIEMPO = /^\s*[✘✓]\s+(?:\d+\s+)?.*?((?:e2e\/)?[\w.\/-]+\.spec\.mjs):\d+:\d+.*?\((\d+(?:\.\d+)?)(ms|s|m)\)\s*$/;
// Línea resumen de run-tests.mjs: «  12.34 s · nombre-paso»
const LINEA_UNIT_TIEMPO = /^\s*(\d+(?:\.\d+)?)\s+s\s+·\s+([\w-]+)\s*$/;
const PASOS_NO_UNIT = new Set(["playwright-e2e", "playwright-perf", "beta-sources", "build"]);
const CONCLUSION_INCOMPLETA = new Set(["cancelled", "timed_out", "skipped", "startup_failure", "action_required"]);
const POR_FOTOGRAMA = new Set([
  "plan-velo-fundido.spec.mjs",
  "recibos-ver-menos-sube.spec.mjs",
  "recibos-suave.spec.mjs",
  "recibos-despliegue-personas.spec.mjs",
]);

function esPerfSpec(p) {
  const nombre = String(p || "").split(/[\\/]/).pop();
  return POR_FOTOGRAMA.has(nombre) ||
    /^(?:tr-emparejado-rendimiento|dashboard-memo-profile|inicio-v42-rendimiento|rendimiento(?:-(?:tabs|sostenido))?)\.spec\.mjs$/.test(nombre);
}

function limpiaLinea(linea) {
  return String(linea || "").replace(TS_ACTIONS_RE, "").replace(ANSI_RE, "");
}

function esLineaCorte(linea) {
  const l = limpiaLinea(linea);
  if (/^##\[warning\]trozo cortado/i.test(l) || /^::warning::trozo cortado/i.test(l)) return true;
  if (/^\s*echo\b/i.test(l)) return false;
  return /\b(?:trozo cortado|COLGADO:|The operation was canceled)\b/i.test(l);
}

function tieneCorteEnLog(texto) {
  if (!texto || typeof texto !== "string") return false;
  return texto.split(/\r?\n/).some(esLineaCorte);
}

function logTrasUltimoCorte(texto) {
  const lineas = String(texto || "").split(/\r?\n/);
  let ultimo = -1;
  for (let i = 0; i < lineas.length; i++) if (esLineaCorte(lineas[i])) ultimo = i;
  return ultimo >= 0 ? lineas.slice(ultimo + 1).join("\n") : texto;
}

/** Mediana entera de los pesos positivos: valor prudente para un fichero nuevo que aún no está medido. */
export function medianaPesos(pesos, respaldo = 30) {
  const vals = Object.values(pesos || {}).filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  return vals.length ? Math.round(vals[vals.length >> 1]) : respaldo;
}

function aMs(num, unidad) {
  const n = Number(num);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (unidad === "m") return n * 60_000;
  if (unidad === "s") return n * 1000;
  return n;
}

function normalizaSpec(ruta) {
  const limpia = String(ruta || "").replaceAll("\\", "/").replace(/^\.\//, "");
  return limpia.startsWith("e2e/") ? limpia : "e2e/" + limpia;
}

function sumaSuitesPW(suites, acumMs, ficheroPadre = "") {
  if (!Array.isArray(suites)) return;
  for (const suite of suites) {
    const fSuite = suite?.file || ficheroPadre;
    if (Array.isArray(suite?.specs)) {
      for (const spec of suite.specs) {
        const f = spec?.file || fSuite;
        if (!f || !Array.isArray(spec?.tests)) continue;
        const clave = normalizaSpec(f);
        for (const test of spec.tests) {
          if (!Array.isArray(test?.results)) continue;
          for (const res of test.results) {
            if (Number.isFinite(res?.duration) && res.duration > 0) {
              acumMs.set(clave, (acumMs.get(clave) || 0) + res.duration);
            }
          }
        }
      }
    }
    if (Array.isArray(suite?.suites)) sumaSuitesPW(suite.suites, acumMs, fSuite);
  }
}

/** Extrae segundos por fichero e2e (contando reintentos) de un JSON de Playwright o de un log list. */
export function leerTiemposE2E(texto) {
  if (!texto || typeof texto !== "string") return {};
  const acumMs = new Map();
  const recortado = texto.trim();
  if (recortado.startsWith("{")) {
    try {
      const j = JSON.parse(recortado);
      if (Array.isArray(j?.suites)) sumaSuitesPW(j.suites, acumMs);
    } catch (_) {
      // JSON roto: devolvemos vacío para no tocar la tabla existente.
      return {};
    }
  }
  if (!acumMs.size) {
    for (const raw of texto.split(/\r?\n/)) {
      const m = LINEA_PW_TIEMPO.exec(limpiaLinea(raw));
      if (!m) continue;
      const clave = normalizaSpec(m[1]);
      const ms = aMs(m[2], m[3]);
      if (ms > 0) acumMs.set(clave, (acumMs.get(clave) || 0) + ms);
    }
  }
  const out = {};
  for (const [k, ms] of acumMs) out[k] = Math.max(1, Math.round(ms / 1000));
  return out;
}

/** Extrae segundos por paso unitario de runner-times.json o del resumen de run-tests.mjs. */
export function leerTiemposUnit(texto) {
  if (!texto || typeof texto !== "string") return {};
  const out = {};
  const recortado = texto.trim();
  if (recortado.startsWith("{")) {
    try {
      const j = JSON.parse(recortado);
      if (Array.isArray(j?.phases)) {
        for (const p of j.phases) {
          if (!p?.name || PASOS_NO_UNIT.has(p.name) || !Number.isFinite(p.ms) || p.ms <= 0) continue;
          out[p.name] = Math.max(1, Math.round(p.ms / 1000));
        }
        return out;
      }
    } catch (_) {
      return {};
    }
  }
  for (const raw of texto.split(/\r?\n/)) {
    const m = LINEA_UNIT_TIEMPO.exec(limpiaLinea(raw));
    if (!m || PASOS_NO_UNIT.has(m[2])) continue;
    const s = Math.max(1, Math.round(Number(m[1])));
    out[m[2]] = s;
  }
  return out;
}

/**
 * Mezcla los pesos medidos sobre los anteriores.
 * Un peso nunca baja a menos de la mitad de golpe; subir sí sube entero para no volver a quedarse corto.
 */
export function mezclarPesos(anteriores, medidos) {
  const out = { ...(anteriores || {}) };
  for (const [k, v] of Object.entries(medidos || {})) {
    if (!Number.isFinite(v) || v <= 0) continue;
    const s = Math.max(1, Math.round(v));
    const prev = out[k];
    out[k] = Number.isFinite(prev) && prev > 0 ? Math.max(s, Math.ceil(prev / 2)) : s;
  }
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
}

function diffPesos(anteriores, mezclados) {
  const cambios = [];
  for (const [k, v] of Object.entries(mezclados)) {
    const prev = Object.hasOwn(anteriores, k) ? anteriores[k] : null;
    if (prev !== v) cambios.push({ nombre: k, antes: prev, despues: v });
  }
  return cambios;
}

function leeJsonSeguro(ruta) {
  if (!ruta || !fs.existsSync(ruta)) return {};
  try {
    const j = JSON.parse(fs.readFileSync(ruta, "utf8"));
    return j && typeof j === "object" && !Array.isArray(j) ? j : {};
  } catch (_) {
    return {};
  }
}

/**
 * Registro de una corrida. Un log o JSON suelto no dice de qué run es ni si acabó, así que no cuenta.
 * Sobre JSON:
 *   { "run": "123", "intento": 1,
 *     "plan": { "e2e": ["1/2", "2/2"], "unit": ["1/1"] },
 *     "previstos": { "e2e": ["e2e/a.spec.mjs"], "unit": ["paso-a"] },
 *     "trozos": [ { "parte": "e2e", "shard": "1/2", "acabado": true, "playwright": {…} | "log": "…" },
 *                 { "parte": "unit", "shard": "1/1", "acabado": true, "runner": {…} | "log": "…" } ] }
 * Equivalente en texto, con cabeceras:
 *   # run: 123 / # intento: 1 / # plan-e2e: 1/2 2/2 / # previstos-e2e: e2e/a.spec.mjs …
 *   # trozo-e2e: 1/2 acabado|cortado   (las líneas siguientes son el log de ese trozo)
 *   y lo mismo con -unit.
 */
function lista(v) {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === "string") return v.split(/[\s,]+/).filter(Boolean);
  return null;
}

function trozoDesdeJson(t) {
  const parte = t?.parte === "unit" ? "unit" : "e2e";
  let cortado = t?.cortado === true || t?.acabado === false;
  let medidas = {};
  if (parte === "e2e") {
    if (t?.playwright) medidas = leerTiemposE2E(typeof t.playwright === "string" ? t.playwright : JSON.stringify(t.playwright));
    else if (typeof t?.log === "string") medidas = leerTiemposE2E(t.log);
  } else {
    if (t?.runner) medidas = leerTiemposUnit(typeof t.runner === "string" ? t.runner : JSON.stringify(t.runner));
    else if (typeof t?.log === "string") medidas = leerTiemposUnit(t.log);
  }
  if (typeof t?.log === "string" && tieneCorteEnLog(t.log)) cortado = true;
  return { parte, shard: String(t?.shard ?? ""), acabado: !cortado, medidas };
}

export function leerRegistro(texto) {
  if (!texto || typeof texto !== "string") return null;
  const rec = texto.trim();
  if (rec.startsWith("{")) {
    let j;
    try { j = JSON.parse(rec); } catch (_) { return null; }
    if (!j || typeof j !== "object" || j.run == null || !Array.isArray(j.trozos)) return null;
    const plan = Array.isArray(j.plan) ? { e2e: j.plan } : (j.plan || {});
    const prev = Array.isArray(j.previstos) ? { e2e: j.previstos } : (j.previstos || {});
    return {
      run: String(j.run),
      intento: String(j.intento ?? 1),
      plan: { e2e: lista(plan.e2e), unit: lista(plan.unit) },
      previstos: { e2e: lista(prev.e2e), unit: lista(prev.unit) },
      trozos: j.trozos.map(trozoDesdeJson),
    };
  }
  if (!/^\s*#\s*run\s*:/m.test(texto)) return null;
  const r = { run: null, intento: "1", plan: { e2e: null, unit: null }, previstos: { e2e: null, unit: null }, trozos: [] };
  let actual = null;
  const cuerpo = new Map();
  for (const linea of texto.replace(ANSI_RE, "").split(/\r?\n/)) {
    const h = /^\s*#\s*([\w-]+)\s*:\s*(.*)$/.exec(linea);
    if (!h) { if (actual) cuerpo.get(actual).push(linea); continue; }
    const k = h[1].toLowerCase(), v = h[2].trim();
    if (k === "run") r.run = v;
    else if (k === "intento") r.intento = v;
    else if (k === "plan-e2e") r.plan.e2e = lista(v);
    else if (k === "plan-unit") r.plan.unit = lista(v);
    else if (k === "previstos-e2e") r.previstos.e2e = lista(v);
    else if (k === "previstos-unit") r.previstos.unit = lista(v);
    else if (k === "trozo-e2e" || k === "trozo-unit") {
      const [shard, estado] = v.split(/\s+/);
      actual = { parte: k === "trozo-unit" ? "unit" : "e2e", shard: String(shard || ""), acabado: !/cortad|sin-acabar|incompleto/i.test(estado || "") };
      r.trozos.push(actual);
      cuerpo.set(actual, []);
    }
  }
  if (r.run == null) return null;
  for (const t of r.trozos) {
    const log = cuerpo.get(t).join("\n");
    if (tieneCorteEnLog(log)) t.acabado = false;
    t.medidas = t.parte === "unit" ? leerTiemposUnit(log) : leerTiemposE2E(log);
  }
  return r;
}

/**
 * Una sección (e2e o unit) de un run+intento: completa si están todos los trozos del plan, acabados,
 * y todos los ficheros previstos. Cada trozo cuenta UNA vez aunque venga repetido o en JSON y texto.
 */
function seccionCompleta(regs, parte) {
  const planes = regs.map((r) => r.plan[parte]).filter(Boolean);
  const previstos = regs.map((r) => r.previstos[parte]).filter(Boolean);
  const trozos = regs.flatMap((r) => r.trozos.filter((t) => t.parte === parte));
  if (!planes.length && !trozos.length && !previstos.length) return { presente: false };
  if (!planes.length || !previstos.length || !previstos[0].length) {
    return { presente: true, completa: false, motivo: parte + ": falta plan o previstos" };
  }
  const plan = new Set(planes.flat());
  if (!plan.size) return { presente: true, completa: false, motivo: parte + ": plan vacío" };
  // Un trozo cortado que luego se repitió y acabó cuenta como acabado: basta una copia acabada de ese trozo.
  const acabados = new Set(trozos.filter((t) => t.acabado).map((t) => t.shard));
  const sinAcabar = trozos.find((t) => !acabados.has(t.shard));
  if (sinAcabar) return { presente: true, completa: false, motivo: parte + ": trozo " + sinAcabar.shard + " cortado o sin acabar" };
  for (const s of plan) {
    if (!acabados.has(s)) return { presente: true, completa: false, motivo: parte + ": falta trozo " + s };
  }
  const medidas = {};
  for (const s of new Set(trozos.map((t) => t.shard))) {
    const copias = trozos.filter((x) => x.shard === s && x.acabado);
    // JSON y texto del mismo trozo: se usa la copia con más ficheros, nunca la suma de las dos.
    const elegida = copias.reduce((a, b) => (Object.keys(b.medidas).length > Object.keys(a.medidas).length ? b : a));
    for (const [k, v] of Object.entries(elegida.medidas)) medidas[k] = (medidas[k] || 0) + v;
  }
  const faltan = previstos.flat().filter((f) => !(f in medidas) && !(parte === "e2e" && normalizaSpec(f) in medidas));
  if (faltan.length) {
    return {
      presente: true,
      completa: false,
      motivo: parte + ": faltan " + faltan.length + " previstos (" + faltan.slice(0, 5).join(", ") + ")",
    };
  }
  return { presente: true, completa: true, medidas };
}

function rutaAplicados(salidaE2E, salidaUnit) {
  return path.join(path.dirname(salidaE2E || salidaUnit), "pesos-aplicados.json");
}

/**
 * Lee las entradas (ficheros y/o registros ya parseados) y escribe solo si la corrida está completa.
 * Con `seco: true` calcula los cambios sin escribir en disco.
 * El mismo run+intento cuenta una sola vez aunque se repita o venga en JSON y texto a la vez,
 * y un run+intento ya aplicado no se vuelve a aplicar (así el freno de la mitad no baja dos veces).
 */
export function actualizarPesos({ entradas = [], registros = [], salidaE2E = SALIDA_E2E, salidaUnit = null, seco = false } = {}) {
  const grupos = new Map();
  const mete = (reg) => {
    if (!reg) return;
    const clave = reg.intento ? reg.run + "#" + reg.intento : reg.run;
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(reg);
  };
  for (const f of entradas) {
    if (!f || !fs.existsSync(f)) continue;
    mete(leerRegistro(fs.readFileSync(f, "utf8")));
  }
  for (const r of registros) mete(r);

  const fAplicados = rutaAplicados(salidaE2E, salidaUnit);
  const previos = leeJsonSeguro(fAplicados).aplicados;
  const aplicados = new Set(Array.isArray(previos) ? previos : []);
  let e2eActualizado = false, unitActualizado = false, e2eMedidos = 0, unitMedidos = 0;
  let cambiosE2E = [], cambiosUnit = [];
  const motivos = [];
  const nuevos = [];

  for (const [clave, regs] of grupos) {
    const runSolo = regs[0].run;
    if (aplicados.has(clave) || aplicados.has(runSolo)) {
      motivos.push("corrida " + clave + " ya aplicada");
      continue;
    }
    const e2e = seccionCompleta(regs, "e2e");
    const unit = salidaUnit ? seccionCompleta(regs, "unit") : { presente: false };
    if ((e2e.presente && !e2e.completa) || (unit.presente && !unit.completa)) {
      if (e2e.presente && !e2e.completa) motivos.push(e2e.motivo);
      if (unit.presente && !unit.completa) motivos.push(unit.motivo);
      continue;
    }
    if (!e2e.presente && !unit.presente) {
      motivos.push("corrida " + clave + " sin secciones e2e ni unit");
      continue;
    }
    if (e2e.presente && salidaE2E) {
      const ant = leeJsonSeguro(salidaE2E);
      const mez = mezclarPesos(ant, e2e.medidas);
      cambiosE2E = diffPesos(ant, mez);
      if (!seco) fs.writeFileSync(salidaE2E, JSON.stringify(mez, null, 2) + "\n");
      e2eActualizado = !seco;
      e2eMedidos += Object.keys(e2e.medidas).length;
    }
    if (unit.presente && salidaUnit) {
      const ant = leeJsonSeguro(salidaUnit);
      const mez = mezclarPesos(ant, unit.medidas);
      cambiosUnit = diffPesos(ant, mez);
      if (!seco) fs.writeFileSync(salidaUnit, JSON.stringify(mez, null, 2) + "\n");
      unitActualizado = !seco;
      unitMedidos += Object.keys(unit.medidas).length;
    }
    nuevos.push(clave);
  }
  if (nuevos.length && !seco) {
    fs.writeFileSync(fAplicados, JSON.stringify({ aplicados: [...aplicados, ...nuevos] }, null, 2) + "\n");
  }
  return {
    ok: nuevos.length > 0,
    seco,
    e2eActualizado,
    unitActualizado,
    e2eMedidos,
    unitMedidos,
    cambiosE2E,
    cambiosUnit,
    motivo: nuevos.length ? "" : (motivos.join("; ") || "sin registros completos"),
  };
}

// ── Lectura de una corrida ya acabada de .github/workflows/beta.yml con gh ──

function ghPorDefecto(args) {
  return execFileSync("gh", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"], // el error ya va en el motivo
  });
}

/** Los gh nuevos piden permiso para los colores del registro; los de antes no conocen la opción. */
function leeLogTrabajo(gh, repo, id) {
  const ruta = "repos/" + repo + "/actions/jobs/" + id + "/logs";
  try { return gh(["api", "--allow-escape-sequences", ruta]); }
  catch (e) {
    if (!/unknown flag/i.test(String(e?.stderr || "") + String(e?.message || ""))) throw e;
    return gh(["api", ruta]);
  }
}

function detectaRepo() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  try {
    const url = execFileSync("git", ["remote", "get-url", "origin"], { cwd: root, encoding: "utf8" }).trim();
    const m = /github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/.exec(url);
    if (m) return m[1];
  } catch (_) { /* sin remoto github */ }
  return "JuanjoAvila/Aely";
}

function parseJsonPaginado(texto) {
  const s = String(texto || "").trim();
  if (!s) return [];
  try { return [JSON.parse(s)]; } catch (_) { /* múltiples páginas concatenadas por --paginate */ }
  const out = [];
  let depth = 0, inStr = false, esc = false, inicio = -1;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; continue; }
    if (c === "{" || c === "[") { if (depth === 0) inicio = i; depth++; }
    else if (c === "}" || c === "]") {
      depth--;
      if (depth === 0 && inicio >= 0) {
        out.push(JSON.parse(s.slice(inicio, i + 1)));
        inicio = -1;
      }
    }
  }
  return out;
}

function parseaLogPlan(log) {
  let e2eTodos = false, e2eNinguno = false, e2eLista = null;
  let unitTodos = false, unitLista = null;
  let ciUnit = null, ciE2E = null;
  for (const raw of String(log || "").split(/\r?\n/)) {
    const l = limpiaLinea(raw).trim();
    let m;
    if ((m = /^e2e:\s*(.+)$/.exec(l))) {
      const v = m[1].trim();
      if (/^TODOS$/i.test(v)) e2eTodos = true;
      else if (/^ninguno$/i.test(v)) e2eNinguno = true;
      else e2eLista = v.split(",").map((x) => x.trim()).filter(Boolean).map(normalizaSpec).filter((f) => !esPerfSpec(f));
    } else if ((m = /^steps:\s*(.+)$/.exec(l))) {
      const v = m[1].trim();
      if (/^todos los unitarios$/i.test(v)) unitTodos = true;
      else unitLista = v.split(",").map((x) => x.trim()).filter((x) => x && !PASOS_NO_UNIT.has(x));
    } else if ((m = /^CI:\s*unit=(\d+)\s+trozos\s+beta-sources=(\d+)\s+trozos\s+e2e=(\d+)\s+jobs$/.exec(l))) {
      ciUnit = Number(m[1]);
      ciE2E = Number(m[3]);
    }
  }
  return { e2eTodos, e2eNinguno, e2eLista, unitTodos, unitLista, ciUnit, ciE2E };
}

function specsEnArbol(gh, repo, headSha) {
  if (headSha) {
    const txt = gh(["api", "repos/" + repo + "/git/trees/" + headSha + "?recursive=1"]);
    const j = JSON.parse(txt);
    if (Array.isArray(j?.tree)) {
      return j.tree
        .filter((t) => typeof t?.path === "string" && t.path.startsWith("e2e/") && t.path.endsWith(".spec.mjs") && !esPerfSpec(t.path))
        .map((t) => t.path);
    }
  }
  return fs.readdirSync(path.join(root, "e2e"), { recursive: true })
    .map((p) => "e2e/" + String(p).replaceAll("\\", "/"))
    .filter((p) => p.endsWith(".spec.mjs") && !esPerfSpec(p));
}

function rangoShards(n) {
  return Array.from({ length: n }, (_, i) => (i + 1) + "/" + n);
}

/**
 * Monta el sobre de una corrida acabada de .github/workflows/beta.yml leyéndola con `gh`,
 * mezclando intentos (por cada trozo vale su último intento acabado) y aplica los pesos.
 * Si falta algo, algún trozo quedó cortado sin repetir o `gh` falla, no escribe nada y explica por qué.
 */
export function actualizarDesdeRun({
  runId,
  repo = detectaRepo(),
  salidaE2E = SALIDA_E2E,
  salidaUnit = SALIDA_UNIT,
  seco = false,
  gh = ghPorDefecto,
} = {}) {
  const id = String(runId || "").trim();
  if (!/^\d+$/.test(id)) return { ok: false, seco, e2eActualizado: false, unitActualizado: false, e2eMedidos: 0, unitMedidos: 0, motivo: "run id inválido: " + id };

  let run;
  try {
    run = JSON.parse(gh(["api", "repos/" + repo + "/actions/runs/" + id]));
  } catch (e) {
    return { ok: false, seco, e2eActualizado: false, unitActualizado: false, e2eMedidos: 0, unitMedidos: 0, motivo: "gh falló al leer la corrida " + id + ": " + String(e?.message || e) };
  }
  if (!run || run.status !== "completed") {
    return { ok: false, seco, e2eActualizado: false, unitActualizado: false, e2eMedidos: 0, unitMedidos: 0, motivo: "la corrida " + id + " no está acabada (status=" + (run?.status ?? "desconocido") + ")" };
  }

  const maxIntento = Math.max(1, Number(run.run_attempt) || 1);
  // Por cada nombre de trabajo guardamos su último intento (al repetir solo rojos, el intento 2 no trae los verdes del 1).
  const porNombre = new Map();
  for (let intento = 1; intento <= maxIntento; intento++) {
    let paginas;
    try {
      const raw = gh(["api", "--paginate", "repos/" + repo + "/actions/runs/" + id + "/attempts/" + intento + "/jobs?per_page=100"]);
      paginas = parseJsonPaginado(raw);
    } catch (e) {
      return { ok: false, seco, e2eActualizado: false, unitActualizado: false, e2eMedidos: 0, unitMedidos: 0, motivo: "gh falló al listar trabajos del intento " + intento + ": " + String(e?.message || e) };
    }
    const jobs = paginas.flatMap((p) => (Array.isArray(p?.jobs) ? p.jobs : []));
    for (const j of jobs) {
      if (!j?.name) continue;
      const att = Number(j.run_attempt) || intento;
      const prev = porNombre.get(j.name);
      if (!prev || att > prev.att || (att === prev.att && Number(j.id) > Number(prev.job.id))) {
        porNombre.set(j.name, { att, job: j });
      }
    }
  }

  const planEntry = porNombre.get("plan");
  if (!planEntry || planEntry.job.status !== "completed" || planEntry.job.conclusion !== "success") {
    return { ok: false, seco, e2eActualizado: false, unitActualizado: false, e2eMedidos: 0, unitMedidos: 0, motivo: "el trabajo «plan» no existe o no acabó en verde" };
  }

  let planLog;
  try {
    planLog = leeLogTrabajo(gh, repo, planEntry.job.id);
  } catch (e) {
    return { ok: false, seco, e2eActualizado: false, unitActualizado: false, e2eMedidos: 0, unitMedidos: 0, motivo: "gh falló al leer el log de «plan»: " + String(e?.message || e) };
  }

  const p = parseaLogPlan(planLog);
  let previstosE2E = null;
  if (p.e2eTodos) {
    try {
      previstosE2E = specsEnArbol(gh, repo, run.head_sha);
    } catch (e) {
      return { ok: false, seco, e2eActualizado: false, unitActualizado: false, e2eMedidos: 0, unitMedidos: 0, motivo: "gh falló al leer el árbol de e2e en " + run.head_sha + ": " + String(e?.message || e) };
    }
  } else if (Array.isArray(p.e2eLista) && p.e2eLista.length) {
    previstosE2E = p.e2eLista;
  }

  const e2eJobs = [];
  const unitJobs = [];
  let perfJobsCount = 0;
  for (const { job } of porNombre.values()) {
    let m;
    if ((m = /^(?:rapida )?e2e (\d+\/\d+)$/.exec(job.name))) e2eJobs.push({ shard: m[1], job });
    else if (/^(?:rapida )?e2e-perf(?: \d+\/\d+)?$/.test(job.name)) perfJobsCount++;
    else if ((m = /^(?:rapida )?unit \((\d+\/\d+)\)$/.exec(job.name))) unitJobs.push({ shard: m[1], job });
  }

  let planE2E = null;
  if (previstosE2E && previstosE2E.length) {
    const nDesdeJobs = e2eJobs.length ? Number(e2eJobs[0].shard.split("/")[1]) : 0;
    const nEsperado = p.ciE2E != null ? Math.max(0, p.ciE2E - perfJobsCount) : nDesdeJobs;
    const n = nEsperado || nDesdeJobs;
    if (n <= 0) {
      return { ok: false, seco, e2eActualizado: false, unitActualizado: false, e2eMedidos: 0, unitMedidos: 0, motivo: "el plan prevé e2e pero no hay trozos e2e en la corrida" };
    }
    planE2E = rangoShards(n);
  }

  let planUnit = null;
  const esperaUnit = Boolean(p.unitTodos || (Array.isArray(p.unitLista) && p.unitLista.length));
  if (esperaUnit && salidaUnit) {
    const nDesdeJobs = unitJobs.length ? Number(unitJobs[0].shard.split("/")[1]) : 0;
    const n = p.ciUnit != null ? p.ciUnit : nDesdeJobs;
    if (n <= 0) {
      return { ok: false, seco, e2eActualizado: false, unitActualizado: false, e2eMedidos: 0, unitMedidos: 0, motivo: "el plan prevé unitarios pero no hay trozos unit en la corrida" };
    }
    planUnit = rangoShards(n);
  }

  const trozos = [];
  const leeTrozo = (parte, shard, job) => {
    const inconcluso = job.status !== "completed" || CONCLUSION_INCOMPLETA.has(job.conclusion);
    if (inconcluso) {
      trozos.push({ parte, shard, acabado: false, medidas: {} });
      return null;
    }
    let log;
    try {
      log = leeLogTrabajo(gh, repo, job.id);
    } catch (e) {
      return "gh falló al leer el log de " + job.name + ": " + String(e?.message || e);
    }
    const cortadoEnLog = tieneCorteEnLog(log);
    if (job.conclusion !== "success" && cortadoEnLog) {
      trozos.push({ parte, shard, acabado: false, medidas: {} });
      return null;
    }
    const logFinal = job.conclusion === "success" && cortadoEnLog ? logTrasUltimoCorte(log) : log;
    if (parte === "unit" && !/── Duración total:/.test(logFinal)) {
      trozos.push({ parte, shard, acabado: false, medidas: {} });
      return null;
    }
    const medidas = parte === "unit" ? leerTiemposUnit(logFinal) : leerTiemposE2E(logFinal);
    trozos.push({ parte, shard, acabado: true, medidas });
    return null;
  };

  for (const { shard, job } of e2eJobs) {
    const err = leeTrozo("e2e", shard, job);
    if (err) return { ok: false, seco, e2eActualizado: false, unitActualizado: false, e2eMedidos: 0, unitMedidos: 0, motivo: err };
  }
  if (planUnit) {
    for (const { shard, job } of unitJobs) {
      const err = leeTrozo("unit", shard, job);
      if (err) return { ok: false, seco, e2eActualizado: false, unitActualizado: false, e2eMedidos: 0, unitMedidos: 0, motivo: err };
    }
  }

  let previstosUnit = null;
  if (planUnit) {
    if (Array.isArray(p.unitLista) && p.unitLista.length) {
      previstosUnit = p.unitLista;
    } else if (p.unitTodos) {
      // run-tests.mjs imprime en el log las 8 etapas más lentas por trozo: cuando todos los trozos del plan
      // han llegado a «── Duración total:», esas etapas medidas son los pesos que se actualizan.
      const medidos = [...new Set(trozos.filter((t) => t.parte === "unit" && t.acabado).flatMap((t) => Object.keys(t.medidas)))];
      previstosUnit = medidos;
    }
  }

  const registro = {
    run: id,
    intento: "final",
    plan: { e2e: planE2E, unit: planUnit },
    previstos: { e2e: previstosE2E, unit: previstosUnit },
    trozos,
  };
  return actualizarPesos({ registros: [registro], salidaE2E, salidaUnit, seco });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let salidaE2E = SALIDA_E2E;
  let salidaUnit = SALIDA_UNIT;
  let runId = null;
  let repo = null;
  let seco = false;
  const entradas = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--salida") salidaE2E = path.resolve(args[++i]);
    else if (args[i] === "--salida-unit") salidaUnit = path.resolve(args[++i]);
    else if (args[i] === "--run") runId = args[++i];
    else if (args[i] === "--repo") repo = args[++i];
    else if (args[i] === "--dry-run" || args[i] === "--seco") seco = true;
    else if (!args[i].startsWith("-")) entradas.push(path.resolve(args[i]));
  }

  if (runId != null) {
    const r = actualizarDesdeRun({ runId, ...(repo ? { repo } : {}), salidaE2E, salidaUnit, seco });
    if (!r.ok) {
      console.error("❌ No se actualizan los pesos (run " + runId + "): " + r.motivo);
      process.exitCode = 1;
    } else if (seco) {
      console.log("ℹ [en seco] run " + runId + ": " + r.e2eMedidos + " specs e2e (" + r.cambiosE2E.length + " cambios), " + r.unitMedidos + " pasos unit (" + r.cambiosUnit.length + " cambios)");
      if (r.cambiosE2E.length) {
        console.log("  e2e (" + r.cambiosE2E.length + " cambios, muestra):");
        for (const c of r.cambiosE2E.slice(0, 20)) console.log("    " + c.nombre + ": " + (c.antes ?? "nuevo") + " → " + c.despues);
      }
      if (r.cambiosUnit.length) {
        console.log("  unit (" + r.cambiosUnit.length + " cambios):");
        for (const c of r.cambiosUnit) console.log("    " + c.nombre + ": " + (c.antes ?? "nuevo") + " → " + c.despues);
      }
    } else {
      if (r.e2eActualizado) console.log("✅ " + path.relative(root, salidaE2E) + ": " + r.e2eMedidos + " specs medidos (" + r.cambiosE2E.length + " cambios)");
      if (r.unitActualizado) console.log("✅ " + path.relative(root, salidaUnit) + ": " + r.unitMedidos + " pasos medidos (" + r.cambiosUnit.length + " cambios)");
    }
  } else {
    if (!entradas.length) {
      for (const def of ["test-results/playwright.json", "test-results/runner-times.json"]) {
        const p = path.join(root, def);
        if (fs.existsSync(p)) entradas.push(p);
      }
    }
    const r = actualizarPesos({ entradas, salidaE2E, salidaUnit, seco });
    if (r.e2eActualizado) console.log("✅ " + path.relative(root, salidaE2E) + ": " + r.e2eMedidos + " specs medidos");
    if (r.unitActualizado) console.log("✅ " + path.relative(root, salidaUnit) + ": " + r.unitMedidos + " pasos medidos");
    if (!r.e2eActualizado && !r.unitActualizado) console.log("ℹ sin tiempos válidos en las entradas: no se cambia nada");
  }
}
