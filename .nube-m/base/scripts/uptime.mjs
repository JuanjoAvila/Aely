#!/usr/bin/env node
/**
 * Alerta de caída de la nube: la página publicada, el REST de Supabase y una
 * función ligera. Sentry solo ve el cliente y `npm run salud` hay que lanzarlo
 * a mano; si Pages, PostgREST o las Edge se caen, hasta ahora nadie se enteraba.
 *
 * La clave anon NO está en este fichero. La pone el workflow en SUPABASE_ANON_KEY.
 * La URL sale de SUPABASE_URL y, si falta, de SUPABASE_PROJECT_REF (el mismo
 * nombre que ya usa `.github/workflows/supabase.yml`). No se usan
 * SUPABASE_ACCESS_TOKEN ni SUPABASE_DB_PASSWORD: son la llave de gestión y la
 * contraseña de la base, y mandarlas al REST público las sacaría de su sitio.
 *
 * La función es `help-assistant` con OPTIONS: `withCors` contesta «ok» antes de
 * entrar al handler, así que no hay cuerpo, ni ingest, ni bancos, ni movimientos.
 * Un 401 del gateway también vale (no es 5xx): la plataforma ha contestado.
 *
 * Dos fallos seguidos (la pasada anterior del mismo workflow, no esta) abren un
 * issue. Uno suelto no: un timeout no es una caída. Al volver, se cierra.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const APP_URL = "https://juanjoavila.github.io/Aely/";
/** Manifiesto del OTA: si falta o no trae versión, los móviles no se actualizan. */
export const VERSION_URL = APP_URL + "version.json";
export const FUNCION = "help-assistant";
export const TIMEOUT_MS = 10_000;
export const REINTENTOS = 2;
export const ETIQUETA = "uptime";

// Acepta los dos nombres: el título cambia a Fuvy (12/12/2026) cuando se promocione, y hasta entonces
// producción sigue diciendo Aely. Sin esto el vigía daría la web por caída el día del promote.
const TITULO = /<title>\s*(Aely|Fuvy)\s*<\/title>/i;

export function redactar(texto, secretos) {
  let s = String(texto ?? "");
  for (const sec of secretos || []) {
    const valor = String(sec || "");
    if (valor.length >= 6) s = s.split(valor).join("•••");
  }
  return s;
}

/** Solo el host de Supabase. Una URL rara no recibe la clave. */
export function urlSupabase(env) {
  const directa = String((env && env.SUPABASE_URL) || "").trim().replace(/\/+$/, "");
  if (directa) {
    try {
      const u = new URL(directa);
      const hostOk = u.protocol === "https:" && /(^|\.)supabase\.co$/i.test(u.hostname);
      if (hostOk && !u.username && !u.password && !u.search && !u.hash) return u.origin;
    } catch { /* no es una URL */ }
    return "";
  }
  const ref = String((env && env.SUPABASE_PROJECT_REF) || "").trim();
  if (/^[a-z0-9]{10,40}$/.test(ref)) return "https://" + ref + ".supabase.co";
  return "";
}

function detalleDe(status, cuerpoTitulo) {
  if (!status) return "sin respuesta";
  if (cuerpoTitulo === false) return "HTTP 200 sin el título";
  return "HTTP " + status;
}

async function unaVez(fetchImpl, url, init, timeoutMs) {
  let signal;
  try { signal = AbortSignal.timeout(timeoutMs); }
  catch { signal = undefined; }
  try {
    const res = await fetchImpl(url, signal ? { ...init, signal } : init);
    const status = res && Number(res.status) || 0;
    return { status, res };
  } catch (e) {
    const nombre = e && (e.name === "TimeoutError" || e.name === "AbortError") ? "tiempo agotado" : "sin respuesta";
    return { status: 0, detalle: nombre };
  }
}

async function descartar(res) {
  try { if (res && res.body && res.body.cancel) await res.body.cancel(); }
  catch { /* el cuerpo ya estaba cerrado */ }
}

async function reintentar(fn, reintentos, pausa) {
  let ultimo;
  const veces = (reintentos ?? REINTENTOS) + 1;
  for (let i = 0; i < veces; i++) {
    ultimo = await fn();
    if (ultimo.ok) return ultimo;
    if (i < veces - 1 && pausa) await pausa();
  }
  return ultimo;
}

async function comprobarPagina(fetchImpl, timeoutMs) {
  const hecho = await unaVez(fetchImpl, APP_URL, { method: "GET", redirect: "follow" }, timeoutMs);
  if (!hecho.res) return { ok: false, detalle: hecho.detalle || "sin respuesta" };
  let body = "";
  try { body = await hecho.res.text(); }
  catch { body = ""; }
  const tituloOk = TITULO.test(body);
  const ok = hecho.status === 200 && tituloOk;
  return { ok, detalle: ok ? "ok" : detalleDe(hecho.status, hecho.status === 200 ? tituloOk : undefined) };
}

async function comprobarVersion(fetchImpl, timeoutMs) {
  const hecho = await unaVez(fetchImpl, VERSION_URL, { method: "GET", redirect: "follow", headers: { Accept: "application/json" } }, timeoutMs);
  if (!hecho.res) return { ok: false, detalle: hecho.detalle || "sin respuesta" };
  if (hecho.status !== 200) { await descartar(hecho.res); return { ok: false, detalle: "HTTP " + hecho.status }; }
  let datos = null;
  try { datos = JSON.parse(await hecho.res.text()); }
  catch { datos = null; }
  const ok = !!(datos && /^\d+\.\d+\.\d+$/.test(String(datos.version || "")));
  return { ok, detalle: ok ? "ok" : "HTTP 200 sin versión" };
}

/**
 * La URL y la clave anon ya son públicas: van en `src/modules/00-core.js`
 * (protegidas con RLS). Si el workflow no trae secreto, se leen de ahí, así
 * que no hace falta crear ninguno. Nunca se imprimen.
 */
export function configPublica(texto) {
  const s = String(texto || "");
  const url = (s.match(/SUPABASE_URL:\s*"([^"]+)"/) || [])[1] || "";
  const key = (s.match(/SUPABASE_ANON_KEY:\s*"([^"]+)"/) || [])[1] || "";
  return { SUPABASE_URL: url, SUPABASE_ANON_KEY: key };
}

export function envConPublica(env, textoCore) {
  const out = { ...(env || {}) };
  const pub = configPublica(textoCore);
  if (!String(out.SUPABASE_ANON_KEY || "").trim() && pub.SUPABASE_ANON_KEY) out.SUPABASE_ANON_KEY = pub.SUPABASE_ANON_KEY;
  if (!urlSupabase(out) && pub.SUPABASE_URL) out.SUPABASE_URL = pub.SUPABASE_URL;
  return out;
}

/**
 * La raíz `/rest/v1/` (OpenAPI) ya solo la abre la service_role: con la anon
 * contesta 401 siempre, aunque todo esté bien. Se pide una tabla real con
 * `limit=0`: un 2xx vale, y un 401/403 con código 42501 también, porque ese
 * «sin permiso» lo da Postgres en persona (la base está viva). Sin filas.
 */
export const REST_RUTA = "/rest/v1/app_events?select=id&limit=0";

async function comprobarRest(fetchImpl, base, key, timeoutMs) {
  const hecho = await unaVez(fetchImpl, base + REST_RUTA, {
    method: "GET",
    redirect: "manual",
    headers: { apikey: key, Authorization: "Bearer " + key, Accept: "application/json" },
  }, timeoutMs);
  if (!hecho.status) return { ok: false, detalle: hecho.detalle || "sin respuesta" };
  if (hecho.status >= 200 && hecho.status < 300) { await descartar(hecho.res); return { ok: true, detalle: "ok" }; }
  let codigo = "";
  if (hecho.status === 401 || hecho.status === 403) {
    try { codigo = String((JSON.parse(await hecho.res.text()) || {}).code || ""); }
    catch { codigo = ""; }
  } else {
    await descartar(hecho.res);
  }
  const ok = codigo === "42501";
  return { ok, detalle: ok ? "ok" : "HTTP " + hecho.status };
}

async function comprobarFuncion(fetchImpl, base, key, timeoutMs) {
  const hecho = await unaVez(fetchImpl, base + "/functions/v1/" + FUNCION, {
    method: "OPTIONS",
    redirect: "manual",
    headers: { apikey: key, Authorization: "Bearer " + key },
  }, timeoutMs);
  if (hecho.res) await descartar(hecho.res);
  if (!hecho.status) return { ok: false, detalle: hecho.detalle || "sin respuesta" };
  // 401/405 cuentan: el gateway o la función han contestado. 5xx es caída.
  const ok = hecho.status < 500;
  return { ok, detalle: ok ? "ok" : "HTTP " + hecho.status };
}

/**
 * @returns {{ configurado: boolean, ok: boolean, fallos: {id: string, que: string, detalle: string}[], lineas: string[] }}
 */
export async function comprobar(opts) {
  const env = (opts && opts.env) || {};
  const fetchImpl = (opts && opts.fetch) || fetch;
  const timeoutMs = (opts && opts.timeoutMs) || TIMEOUT_MS;
  const reintentos = opts && opts.reintentos != null ? opts.reintentos : REINTENTOS;
  const pausa = opts && opts.pausa;
  const base = urlSupabase(env);
  const key = String(env.SUPABASE_ANON_KEY || "").trim();
  if (!base || !key) {
    return {
      configurado: false, ok: false, fallos: [],
      lineas: ["configuración incompleta: falta la URL de Supabase o la clave anon"],
    };
  }
  const piezas = [
    ["pagina", "página", () => comprobarPagina(fetchImpl, timeoutMs)],
    ["version", "versión publicada", () => comprobarVersion(fetchImpl, timeoutMs)],
    ["rest", "base de datos", () => comprobarRest(fetchImpl, base, key, timeoutMs)],
    ["funcion", "función de ayuda", () => comprobarFuncion(fetchImpl, base, key, timeoutMs)],
  ];
  const hechos = [];
  for (const [id, que, fn] of piezas) {
    const r = await reintentar(fn, reintentos, pausa);
    hechos.push({ id, que, ok: !!r.ok, detalle: r.ok ? "ok" : (r.detalle || "sin respuesta") });
  }
  const fallos = hechos.filter((h) => !h.ok).map((h) => ({ id: h.id, que: h.que, detalle: h.detalle }));
  return {
    configurado: true,
    ok: fallos.length === 0,
    fallos,
    lineas: hechos.map((h) => h.que + ": " + (h.ok ? "ok" : "mal (" + h.detalle + ")")),
  };
}

export function decidir({ configurado, ok, fallos, anteriorFallo, issues }) {
  const abiertos = Array.isArray(issues) ? issues : [];
  if (!configurado) return { accion: "nada", codigo: 2, titulo: "", cuerpo: "", issues: [] };
  if (ok) {
    if (!abiertos.length) return { accion: "nada", codigo: 0, titulo: "", cuerpo: "", issues: [] };
    return {
      accion: "cerrar", codigo: 0, titulo: "", issues: abiertos,
      cuerpo: "Ha vuelto: la página, la base de datos y la función de ayuda responden.",
    };
  }
  const que = (fallos || []).map((f) => f.que).join(", ");
  const titulo = "Caída: " + que;
  if (abiertos.length) {
    const sigue = (fallos || []).map((f) => f.que + " (" + f.detalle + ")").join(", ");
    return { accion: "comentar", codigo: 1, titulo, issues: abiertos, cuerpo: "Sigue caída: " + sigue + "." };
  }
  if (anteriorFallo) {
    const detalle = (fallos || []).map((f) => "- " + f.que + ": " + f.detalle).join("\n");
    return {
      accion: "abrir", codigo: 1, titulo, issues: [],
      cuerpo: "La comprobación ha fallado dos veces seguidas.\n\n" + detalle
        + "\n\nNo hay datos de cuentas ni de movimientos en este aviso.",
    };
  }
  return { accion: "nada", codigo: 1, titulo, cuerpo: "", issues: [] };
}

async function ghTexto(gh, args) {
  const r = await gh(args);
  if (!r || r.status !== 0) {
    const msg = (r && (r.stderr || r.stdout)) || "gh ha fallado";
    throw new Error(String(msg).trim() || "gh ha fallado");
  }
  return r.stdout || "";
}

export async function pasadaAnteriorFallo(gh, env) {
  const stdout = await ghTexto(gh, ["run", "list", "--workflow", "uptime.yml", "--limit", "15", "--json", "databaseId,conclusion,status"]);
  const runs = JSON.parse(stdout || "[]");
  const actual = String((env && env.GITHUB_RUN_ID) || "");
  const previa = (Array.isArray(runs) ? runs : []).find((run) => run && run.status === "completed" && String(run.databaseId) !== actual);
  return !!(previa && previa.conclusion === "failure");
}

export async function issuesAbiertos(gh) {
  const stdout = await ghTexto(gh, ["issue", "list", "--label", ETIQUETA, "--state", "open", "--json", "number,title", "--limit", "20"]);
  const lista = JSON.parse(stdout || "[]");
  return (Array.isArray(lista) ? lista : []).filter((i) => i && Number.isInteger(i.number));
}

async function asegurarEtiqueta(gh) {
  const stdout = await ghTexto(gh, ["label", "list", "--search", ETIQUETA, "--limit", "50", "--json", "name"]);
  const nombres = JSON.parse(stdout || "[]").map((x) => x && x.name);
  if (nombres.includes(ETIQUETA)) return;
  await ghTexto(gh, ["label", "create", ETIQUETA, "--color", "B60205", "--description", "Caída de la página, la base o las funciones"]);
}

async function aplicar(gh, decision) {
  if (decision.accion === "abrir") {
    await asegurarEtiqueta(gh);
    await ghTexto(gh, ["issue", "create", "--title", decision.titulo, "--label", ETIQUETA, "--body", decision.cuerpo]);
    return;
  }
  for (const issue of decision.issues) {
    if (decision.accion === "comentar") {
      await ghTexto(gh, ["issue", "comment", String(issue.number), "--body", decision.cuerpo]);
    } else if (decision.accion === "cerrar") {
      await ghTexto(gh, ["issue", "close", String(issue.number), "--comment", decision.cuerpo]);
    }
  }
}

export async function ejecutar(deps) {
  const env = (deps && deps.env) || {};
  const secretos = [env.SUPABASE_ANON_KEY, env.SUPABASE_ACCESS_TOKEN, env.SUPABASE_DB_PASSWORD, env.GH_TOKEN, env.GITHUB_TOKEN].filter(Boolean);
  const log = (deps && deps.log) || (() => {});
  const decir = (linea) => log(redactar(linea, secretos));
  const resultado = await comprobar({
    env, fetch: deps && deps.fetch, timeoutMs: deps && deps.timeoutMs,
    reintentos: deps && deps.reintentos, pausa: deps && deps.pausa,
  });
  for (const linea of resultado.lineas) decir(linea);
  if (!resultado.configurado) {
    decir("No abro un issue de caída: es configuración, no una caída.");
    return { codigo: 2, accion: "nada", titulo: "", cuerpo: "", salida: resultado };
  }
  let issues = [];
  let anteriorFallo = false;
  const gh = deps && deps.gh;
  const hayToken = !!(env.GITHUB_TOKEN || env.GH_TOKEN);
  // gh a veces devuelve el cuerpo que le mandamos, y ese cuerpo no debe
  // repetir la clave si una comprobación la hubiera colado en un mensaje.
  const ghSeguro = gh && (hayToken || (deps && deps.forzarGh)) ? async (args) => {
    const r = await gh(args.map((a) => redactar(String(a), secretos)));
    return {
      status: r ? r.status : 1,
      stdout: redactar(r && r.stdout, secretos),
      stderr: redactar(r && r.stderr, secretos),
    };
  } : null;
  if (ghSeguro) {
    try { issues = await issuesAbiertos(ghSeguro); }
    catch (e) {
      decir("No he podido leer los issues abiertos (" + redactar(e.message, secretos) + ").");
      issues = [];
    }
    try { anteriorFallo = await pasadaAnteriorFallo(ghSeguro, env); }
    catch (e) {
      decir("No he podido leer la pasada anterior (" + redactar(e.message, secretos) + "). No abro un issue nuevo.");
      anteriorFallo = false;
    }
  }
  const decision = decidir({ ...resultado, anteriorFallo, issues });
  const limpia = {
    ...decision,
    titulo: redactar(decision.titulo, secretos),
    cuerpo: redactar(decision.cuerpo, secretos),
  };
  if (limpia.accion === "nada" && !resultado.ok) decir("Primera caída seguida: no abro issue todavía.");
  if (limpia.accion !== "nada") {
    if (!ghSeguro) throw new Error("había que " + limpia.accion + " un issue y no hay gh");
    try { await aplicar(ghSeguro, limpia); }
    catch (e) { throw new Error(redactar(e && e.message ? e.message : String(e), secretos)); }
    if (limpia.accion === "abrir") decir("Abro issue: " + limpia.titulo);
    else if (limpia.accion === "comentar") decir("Comento el issue de uptime.");
    else decir("Cierro el issue de uptime.");
  }
  return { codigo: limpia.codigo, accion: limpia.accion, titulo: limpia.titulo, cuerpo: limpia.cuerpo, salida: resultado };
}

function ghReal(args) {
  return new Promise((resolve) => {
    const child = spawn("gh", args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("error", (e) => resolve({ status: 127, stdout: "", stderr: String(e && e.message || e) }));
    child.on("close", (status) => resolve({ status: status == null ? 1 : status, stdout, stderr }));
  });
}

const esMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (esMain) {
  let core = "";
  try { core = fs.readFileSync(path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "src/modules/00-core.js"), "utf8"); }
  catch { core = ""; }
  const env = envConPublica(process.env, core);
  const secretos = [env.SUPABASE_ANON_KEY, process.env.GITHUB_TOKEN, process.env.GH_TOKEN].filter(Boolean);
  ejecutar({
    env,
    fetch: globalThis.fetch,
    gh: ghReal,
    log: (l) => console.log(l),
    pausa: () => new Promise((r) => setTimeout(r, 200)),
  }).then((r) => process.exit(r.codigo)).catch((e) => {
    console.error(redactar(e && e.message ? e.message : String(e), secretos));
    process.exit(1);
  });
}
