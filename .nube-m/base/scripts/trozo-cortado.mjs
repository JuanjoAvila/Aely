#!/usr/bin/env node
/**
 * Decide qué hacer cuando un trozo de la vía rápida de beta se corta por tiempo (124/137).
 *
 * Antes, beta.yml hacía un grep ciego de «✘» sobre trozo.log: si una prueba fallaba el primer
 * intento y pasaba en (retry #1), el trozo salía rojo sin repetirse (caso real: run 51779955026,
 * persistencia:18). Aquí solo es rojo sin repetir cuando:
 *   - ya es el segundo corte (dos cortes seguidos = rojo siempre),
 *   - hay un fallo fuera de Playwright (FAILED, ✗, ✕, ✖ o «not ok» al principio de línea), o
 *   - una prueba de Playwright falló en su ÚLTIMO intento (reintentos leídos de playwright.config.mjs).
 * Si la «✘» pasó después o el corte llegó antes de repetirla, se repite el trozo (salida 0).
 *
 * Uso: node scripts/trozo-cortado.mjs --vez <1|2> --parte <e2e|unit> <ruta-trozo.log>
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ANSI_RE = /\x1b\[[0-9;]*[a-zA-Z]/g;
const ROJO_FUERA_PW = /(?:FAILED|✗|✕|✖|^ *not ok\b)/m;
const LINEA_PW = /^\s*([✘✓])\s+(?:\d+\s+)?(.+)$/;
const RETRY_RE = /\(retry #(\d+)\)/;
const DURACION_FINAL_RE = /\s*\(\d+(?:\.\d+)?(?:ms|s|m)\)\s*$/;

/** Lee retries de playwright.config.mjs como lo ve CI, sin fijar el número a mano. */
export async function reintentosPlaywright(configPath = path.join(root, "playwright.config.mjs")) {
  const prevCi = process.env.CI;
  process.env.CI = "1";
  try {
    const mod = await import(pathToFileURL(configPath).href + "?ci=1");
    const r = Number(mod.default?.retries ?? 0);
    if (Number.isInteger(r) && r >= 0) return r;
  } catch (e) {
    // En un checkout ligero sin node_modules (@playwright/test ausente) leemos la clave del fichero.
    if (e?.code !== "ERR_MODULE_NOT_FOUND") throw e;
  } finally {
    if (prevCi === undefined) delete process.env.CI;
    else process.env.CI = prevCi;
  }
  const texto = fs.readFileSync(configPath, "utf8");
  const ternario = /\bretries\s*:\s*process\.env\.CI\s*\?\s*(\d+)\s*:\s*\d+/.exec(texto);
  if (ternario) return Number(ternario[1]);
  const fijo = /\bretries\s*:\s*(\d+)/.exec(texto);
  if (fijo) return Number(fijo[1]);
  throw new Error("No encuentro retries en " + configPath);
}

/** Clave estable de una línea del reporter list de Playwright (sin retry ni duración). */
function clavePrueba(resto) {
  return resto.replace(RETRY_RE, "").replace(DURACION_FINAL_RE, "").trim().replace(/\s+/g, " ");
}

/**
 * @param {string} log contenido de trozo.log
 * @param {{ vez?: number, reintentos?: number, parte?: string }} [opts]
 * @returns {{ accion: "repetir" | "rojo", motivo: string }}
 */
export function decidirCorte(log, { vez = 1, reintentos = 0, parte = "e2e" } = {}) {
  if (!Number.isInteger(vez) || vez < 1 || vez >= 2) {
    return { accion: "rojo", motivo: "dos cortes por tiempo" };
  }
  const limpio = String(log || "").replace(ANSI_RE, "");
  if (ROJO_FUERA_PW.test(limpio)) {
    return { accion: "rojo", motivo: "fallo de runner o prueba sin reintentos" };
  }
  const maxReintentos = parte === "e2e" ? Math.max(0, Number(reintentos) || 0) : 0;
  // Seguimos el último resultado visto por cada prueba: si falló en su último intento (intento >= maxReintentos)
  // y no pasó después, es un rojo real y no tiene sentido repetir el trozo entero.
  const estado = new Map();
  for (const linea of limpio.split(/\r?\n/)) {
    const m = LINEA_PW.exec(linea);
    if (!m) continue;
    const [, simbolo, resto] = m;
    const retryM = RETRY_RE.exec(resto);
    const intento = retryM ? Number(retryM[1]) : 0;
    const clave = clavePrueba(resto);
    const prev = estado.get(clave);
    if (!prev || intento >= prev.intento) {
      estado.set(clave, { simbolo, intento });
    }
  }
  for (const [clave, { simbolo, intento }] of estado) {
    if (simbolo === "✘" && intento >= maxReintentos) {
      return { accion: "rojo", motivo: "falló en su último intento: " + clave };
    }
  }
  return { accion: "repetir", motivo: "sin rojo definitivo en el log" };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let vez = 1, parte = "e2e", ruta = "";
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--vez") vez = Number(args[++i]);
    else if (args[i] === "--parte") parte = args[++i];
    else if (!args[i].startsWith("-")) ruta = args[i];
  }
  if (!ruta) { console.error("Uso: node scripts/trozo-cortado.mjs --vez <1|2> --parte <e2e|unit> <trozo.log>"); process.exit(2); }
  const log = fs.existsSync(ruta) ? fs.readFileSync(ruta, "utf8") : "";
  const reintentos = parte === "e2e" ? await reintentosPlaywright() : 0;
  const r = decidirCorte(log, { vez, reintentos, parte });
  if (r.accion === "rojo") {
    console.error("trozo-cortado: rojo sin repetir (" + r.motivo + ")");
    process.exit(1);
  }
  process.exit(0);
}
