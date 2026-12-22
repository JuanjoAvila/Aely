#!/usr/bin/env node
/**
 * Extracto de marcas del name-suggestion-index válidas en España (sin tocar la app).
 * Lee el JSON `dist/json/nsi.json` del paquete (o un recorte con la misma forma).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import zlib from "node:zlib";

/** Códigos M.49 que tratamos como ámbito mundial o europeo (resto numérico → lista aparte). */
const M49_MUNDO = new Set(["001"]);
const M49_EUROPA = new Set(["150", "039", "151", "154", "155"]);

/**
 * @param {unknown} code
 * @returns {"iso2"|"iso-sub"|"m49"|"geojson"|"coord"|"special"|"desconocido"}
 */
export function clasificarCodigoZona(code) {
  if (Array.isArray(code)) {
    return code.every((x) => typeof x === "number") ? "coord" : "desconocido";
  }
  if (typeof code !== "string") return "desconocido";
  if (/^[a-z]{2}$/.test(code)) return "iso2";
  if (/^[a-z]{2}-[a-z0-9]{1,3}$/i.test(code)) return "iso-sub";
  if (/^\d{3}$/.test(code)) return "m49";
  if (code.endsWith(".geojson")) return "geojson";
  if (code === "conus" || code === "sba") return "special";
  return "desconocido";
}

export function esCodigoEspana(code) {
  if (typeof code === "string") {
    if (code === "es") return true;
    if (/^es[-_]/i.test(code)) return true;
    if (code.endsWith(".geojson") && code.toLowerCase().startsWith("es")) return true;
  }
  return false;
}

/**
 * @param {{ include?: unknown[], exclude?: unknown[] }|undefined} locationSet
 * @param {{ zonasDesconocidas: Set<string> }} acc
 */
export function marcaValidaEnEspana(locationSet, acc) {
  if (!locationSet) return false;
  const inc = locationSet.include || [];
  const exc = locationSet.exclude || [];
  for (const c of inc.concat(exc)) {
    const k = clasificarCodigoZona(c);
    if (k === "desconocido") acc.zonasDesconocidas.add(JSON.stringify(c));
  }
  if (exc.some(esCodigoEspana)) return false;
  if (inc.some(esCodigoEspana)) return true;
  const str = inc.filter((c) => typeof c === "string");
  if (str.some((c) => M49_MUNDO.has(c))) return true;
  if (str.some((c) => M49_EUROPA.has(c))) return true;
  return false;
}

export function tipoDesdeRutaGrupo(rutaGrupo) {
  const partes = rutaGrupo.split("/");
  if (partes.length < 3) return rutaGrupo;
  return partes[partes.length - 2] + "=" + partes[partes.length - 1];
}

function claveMarca(nombre, tipo) {
  return nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .concat("\0", tipo);
}

/**
 * @param {object} root — objeto parseado de nsi.json (con clave `nsi`)
 * @returns {{ marcas: { n: string, o: string[], t: string }[], zonasDesconocidas: string[], tipos: number }}
 */
export function extraerComercios(root) {
  const nsi = root && root.nsi;
  if (!nsi || typeof nsi !== "object") {
    throw new Error("JSON sin objeto `nsi` (¿es dist/json/nsi.json?)");
  }
  const acc = { zonasDesconocidas: new Set() };
  const porClave = new Map();
  const rutas = Object.keys(nsi).sort();
  for (const rutaGrupo of rutas) {
    if (!rutaGrupo.startsWith("brands/")) continue;
    const grupo = nsi[rutaGrupo];
    if (!grupo || !Array.isArray(grupo.items)) continue;
    const tipo = tipoDesdeRutaGrupo(rutaGrupo);
    for (const item of grupo.items) {
      if (!marcaValidaEnEspana(item.locationSet, acc)) continue;
      const nombre = item.displayName || item.tags?.brand || item.tags?.name || "";
      if (!nombre) continue;
      const otros = (item.matchNames || [])
        .filter((x) => x && x !== nombre)
        .slice()
        .sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
      const key = claveMarca(nombre, tipo);
      if (porClave.has(key)) continue;
      porClave.set(key, { n: nombre, o: otros, t: tipo });
    }
  }
  const marcas = [...porClave.values()].sort((a, b) => {
    const c = a.t.localeCompare(b.t);
    if (c !== 0) return c;
    return a.n.localeCompare(b.n, "es", { sensitivity: "base" });
  });
  const tipos = new Set(marcas.map((m) => m.t)).size;
  const zonasDesconocidas = [...acc.zonasDesconocidas].sort();
  return { marcas, zonasDesconocidas, tipos };
}

export function serializarExtracto(datos) {
  return JSON.stringify({
    v: 1,
    zonasDesconocidas: datos.zonasDesconocidas,
    marcas: datos.marcas,
  });
}

export function medirPesosJson(texto) {
  const crudo = Buffer.byteLength(texto, "utf8");
  const gzip = zlib.gzipSync(texto, { level: 9 }).length;
  return { crudo, gzip };
}

function uso() {
  console.error("Uso: catalogo-comercios.mjs <ruta-nsi.json> [--out fichero.json] [--pesos fichero.json]");
  process.exit(2);
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const args = process.argv.slice(2);
  if (!args.length || args[0].startsWith("-")) uso();
  const src = path.resolve(args[0]);
  const outIdx = args.indexOf("--out");
  const pesosIdx = args.indexOf("--pesos");
  const outPath = outIdx >= 0 ? path.resolve(args[outIdx + 1]) : null;
  const pesosPath = pesosIdx >= 0 ? path.resolve(args[pesosIdx + 1]) : null;
  const root = JSON.parse(fs.readFileSync(src, "utf8"));
  const datos = extraerComercios(root);
  const texto = serializarExtracto(datos);
  if (outPath) fs.writeFileSync(outPath, texto);
  else process.stdout.write(texto);
  if (pesosPath) {
    const pesos = {
      comercios: medirPesosJson(texto),
      marcas: datos.marcas.length,
      tipos: datos.tipos,
      zonasDesconocidas: datos.zonasDesconocidas.length,
    };
    fs.writeFileSync(pesosPath, JSON.stringify(pesos, null, 0) + "\n");
  }
  if (!outPath) {
    const p = medirPesosJson(texto);
    console.error(
      "# marcas=" + datos.marcas.length + " tipos=" + datos.tipos + " zonasDesconocidas=" + datos.zonasDesconocidas.length +
        " bytes=" + p.crudo + " gzip=" + p.gzip,
    );
  }
}