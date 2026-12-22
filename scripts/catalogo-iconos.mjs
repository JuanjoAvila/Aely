#!/usr/bin/env node
/**
 * Mapeo revisable tipo OSM → categoría/subcategoría Aely + icono Tabler outline.
 * No adivina: lo no listado queda sin categoría / sin icono.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { medirPesosJson } from "./catalogo-comercios.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(__dirname);

/**
 * Tabla a mano (tipo OSM → cat/sub/icono Tabler). `null` en icono = sin icono a propósito.
 * Solo ids que existen en 00-core.js (CATEGORIES + SUBCATS).
 */
export const TABLA_TIPO = {
  "shop=supermarket": { cat: "super", sub: null, icono: "shopping-cart" },
  "shop=bakery": { cat: "pan", sub: null, icono: "bread" },
  "shop=butcher": { cat: "super", sub: null, icono: "meat" },
  "shop=seafood": { cat: "super", sub: null, icono: "fish" },
  "shop=greengrocer": { cat: "super", sub: null, icono: "apple" },
  "shop=convenience": { cat: "super", sub: null, icono: "shopping-cart" },
  "shop=deli": { cat: "super", sub: null, icono: "shopping-cart" },
  "amenity=restaurant": { cat: "bares", sub: "restaurante", icono: "chef-hat" },
  "amenity=bar": { cat: "bares", sub: "copas", icono: "glass" },
  "amenity=pub": { cat: "bares", sub: "copas", icono: "glass" },
  "amenity=cafe": { cat: "bares", sub: "cafe", icono: "coffee" },
  "amenity=fast_food": { cat: "bares", sub: "comida_rapida", icono: "burger" },
  "amenity=ice_cream": { cat: "heladeria", sub: null, icono: "ice-cream" },
  "shop=ice_cream": { cat: "heladeria", sub: null, icono: "ice-cream" },
  "shop=hairdresser": { cat: "pelu", sub: null, icono: "scissors" },
  "shop=barber": { cat: "pelu", sub: "barberia", icono: "razor" },
  "shop=beauty": { cat: "belleza", sub: "estetica_facial", icono: null },
  "amenity=fuel": { cat: "gasolina", sub: null, icono: "gas-station" },
  "amenity=charging_station": { cat: "transporte", sub: "carga_ev", icono: "charging-pile" },
  "shop=car_repair": { cat: "coche", sub: "taller", icono: "tool" },
  "amenity=car_wash": { cat: "coche", sub: "lavado", icono: null },
  "amenity=parking": { cat: "parking", sub: null, icono: "parking" },
  "amenity=toll_booth": { cat: "peajes", sub: null, icono: null },
  "barrier=toll": { cat: "peajes", sub: null, icono: null },
  "amenity=taxi": { cat: "taxi", sub: null, icono: null },
  "shop=train": { cat: "transporte", sub: "publico", icono: "train" },
  "railway=station": { cat: "transporte", sub: "publico", icono: "train" },
  "aeroway=aerodrome": { cat: "viajes", sub: "vuelos", icono: "plane" },
  "aeroway=terminal": { cat: "viajes", sub: "vuelos", icono: "plane" },
  "tourism=hotel": { cat: "viajes", sub: "alojamiento", icono: "bed" },
  "tourism=motel": { cat: "viajes", sub: "alojamiento", icono: "bed" },
  "tourism=hostel": { cat: "viajes", sub: "alojamiento", icono: "bed" },
  "amenity=pharmacy": { cat: "salud", sub: "farmacia", icono: "pill" },
  "amenity=hospital": { cat: "salud", sub: "medico", icono: "building-hospital" },
  "amenity=clinic": { cat: "salud", sub: "medico", icono: "building-hospital" },
  "amenity=dentist": { cat: "salud", sub: "dentista", icono: "dental" },
  "shop=optician": { cat: "salud", sub: "optica", icono: "eyeglass" },
  "amenity=veterinary": { cat: "mascotas", sub: "veterinario", icono: null },
  "shop=pet": { cat: "mascotas", sub: "pienso", icono: "paw" },
  "shop=clothes": { cat: "ropa", sub: "ropa_adulto", icono: "shirt" },
  "shop=shoes": { cat: "ropa", sub: "calzado", icono: "shoe" },
  "shop=jewelry": { cat: "joyeria", sub: null, icono: "diamond" },
  "shop=watches": { cat: "joyeria", sub: null, icono: "diamond" },
  "shop=hardware": { cat: "hogar", sub: "bricolaje", icono: "hammer" },
  "shop=doityourself": { cat: "hogar", sub: "bricolaje", icono: "hammer" },
  "shop=furniture": { cat: "hogar", sub: "muebles", icono: "sofa" },
  "shop=electronics": { cat: "compras", sub: "electronica", icono: "device-tv" },
  "shop=computer": { cat: "compras", sub: "electronica", icono: "device-tv" },
  "shop=books": { cat: "compras", sub: "libros", icono: "book" },
  "shop=toys": { cat: "hijos", sub: "juguetes", icono: "horse-toy" },
  "shop=florist": { cat: "regalos", sub: "flores", icono: "flower" },
  "leisure=fitness_centre": { cat: "deporte", sub: "gimnasio", icono: "barbell" },
  "amenity=cinema": { cat: "cine", sub: null, icono: "movie" },
  "amenity=school": { cat: "educacion", sub: "colegio", icono: "school" },
  "amenity=kindergarten": { cat: "hijos", sub: "guarderia", icono: "baby-carriage" },
  "amenity=bank": { cat: "comisiones", sub: "mantenimiento", icono: "building-bank" },
  "office=insurance": { cat: "seguros", sub: "seg_hogar", icono: "shield-check" },
  "shop=laundry": { cat: "hogar", sub: "tintoreria", icono: "wash-machine" },
  "shop=dry_cleaning": { cat: "hogar", sub: "tintoreria", icono: "wash-machine" },
  "shop=tobacco": { cat: "tabaco", sub: "estanco", icono: "smoking" },
  "shop=lottery": { cat: "juego", sub: "loterias", icono: null },
  "shop=kiosk": { cat: "tabaco", sub: "estanco", icono: "smoking" },
};

/** Los 47 tipos «obligatorios» del encargo (etiqueta humana → clave OSM principal). */
export const TIPOS_OBLIGATORIOS = {
  supermercado: "shop=supermarket",
  panadería: "shop=bakery",
  carnicería: "shop=butcher",
  pescadería: "shop=seafood",
  frutería: "shop=greengrocer",
  restaurante: "amenity=restaurant",
  bar: "amenity=bar",
  cafetería: "amenity=cafe",
  "comida rápida": "amenity=fast_food",
  heladería: "amenity=ice_cream",
  peluquería: "shop=hairdresser",
  barbería: "shop=barber",
  estética: "shop=beauty",
  gasolinera: "amenity=fuel",
  "recarga eléctrica": "amenity=charging_station",
  taller: "shop=car_repair",
  "lavado de coches": "amenity=car_wash",
  aparcamiento: "amenity=parking",
  peaje: "amenity=toll_booth",
  taxi: "amenity=taxi",
  tren: "railway=station",
  avión: "aeroway=aerodrome",
  hotel: "tourism=hotel",
  farmacia: "amenity=pharmacy",
  hospital: "amenity=hospital",
  dentista: "amenity=dentist",
  óptica: "shop=optician",
  veterinario: "amenity=veterinary",
  "tienda de animales": "shop=pet",
  ropa: "shop=clothes",
  zapatería: "shop=shoes",
  joyería: "shop=jewelry",
  ferretería: "shop=hardware",
  muebles: "shop=furniture",
  electrónica: "shop=electronics",
  libros: "shop=books",
  juguetes: "shop=toys",
  floristería: "shop=florist",
  gimnasio: "leisure=fitness_centre",
  cine: "amenity=cinema",
  colegio: "amenity=school",
  guardería: "amenity=kindergarten",
  banco: "amenity=bank",
  seguros: "office=insurance",
  lavandería: "shop=laundry",
  estanco: "shop=tobacco",
  lotería: "shop=lottery",
};

export function leerCategoriasDesdeCore() {
  const src = fs.readFileSync(path.join(ROOT, "src", "modules", "00-core.js"), "utf8");
  const cats = new Set();
  const catBlock = src.match(/const CATEGORIES = \[([\s\S]*?)\n\];/);
  const reCat = /id:"([a-z_]+)"/g;
  let m;
  if (catBlock) {
    while ((m = reCat.exec(catBlock[1]))) cats.add(m[1]);
  }
  const block = src.match(/const SUBCATS=\{([\s\S]*?)\};/);
  const subs = {};
  if (block) {
    const reSub = /([a-z_]+):\[([^\]]*)\]/g;
    while ((m = reSub.exec(block[1]))) {
      subs[m[1]] = m[2]
        .split(",")
        .map((s) => s.replace(/"/g, "").trim())
        .filter(Boolean);
    }
  }
  for (const id of [
    "ingreso",
    "inversion",
    "traspaso",
    "deudas",
    "hogar_aporte",
    "bizum",
    "otros",
  ]) {
    cats.add(id);
  }
  return { cats, subs };
}

export function validarFila(fila, tax) {
  const out = { cat: fila.cat, sub: fila.sub, icono: fila.icono };
  if (out.cat && !tax.cats.has(out.cat)) throw new Error("categoría inexistente: " + out.cat);
  if (out.sub && (!out.cat || !(tax.subs[out.cat] || []).includes(out.sub))) {
    throw new Error("sub " + out.sub + " no vale bajo " + out.cat);
  }
  return out;
}

/**
 * @param {string[]} tipos — claves `shop=…` / `amenity=…`
 * @returns {{ tipos: object, sinCategoria: number, sinIcono: number, iconosUsados: string[] }}
 */
export function mapearTipos(tipos) {
  const tax = leerCategoriasDesdeCore();
  const unicos = [...new Set(tipos)].sort();
  const tiposOut = {};
  let sinCategoria = 0;
  let sinIcono = 0;
  const iconosSet = new Set();
  for (const t of unicos) {
    const fila = TABLA_TIPO[t];
    if (!fila) {
      tiposOut[t] = { cat: null, sub: null, icono: null };
      sinCategoria++;
      sinIcono++;
      continue;
    }
    const v = validarFila(fila, tax);
    if (!v.cat) sinCategoria++;
    if (!v.icono) sinIcono++;
    else iconosSet.add(v.icono);
    tiposOut[t] = v;
  }
  return {
    tipos: tiposOut,
    sinCategoria,
    sinIcono,
    iconosUsados: [...iconosSet].sort(),
  };
}

export function extraerTrazos(iconosUsados, tablerNodesPath) {
  const all = JSON.parse(fs.readFileSync(tablerNodesPath, "utf8"));
  const out = {};
  for (const name of iconosUsados) {
    if (!all[name]) throw new Error("icono Tabler ausente en nodes: " + name);
    out[name] = all[name];
  }
  return out;
}

function uso() {
  console.error(
    "Uso: catalogo-iconos.mjs --comercios data/catalogo/comercios.json --tabler-nodes ruta/tabler-nodes-outline.json " +
      "[--out-tipos f.json] [--out-trazos f.json] [--pesos f.json]",
  );
  process.exit(2);
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const args = process.argv.slice(2);
  const idx = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? path.resolve(args[i + 1]) : null;
  };
  const comerciosPath = idx("--comercios");
  const nodesPath = idx("--tabler-nodes");
  if (!comerciosPath || !nodesPath) uso();
  const com = JSON.parse(fs.readFileSync(comerciosPath, "utf8"));
  const tiposLista = com.marcas.map((m) => m.t);
  const mapa = mapearTipos(tiposLista);
  for (const osm of Object.values(TIPOS_OBLIGATORIOS)) {
    if (!mapa.tipos[osm] && TABLA_TIPO[osm]) {
      const tax = leerCategoriasDesdeCore();
      mapa.tipos[osm] = validarFila(TABLA_TIPO[osm], tax);
      if (TABLA_TIPO[osm].icono) mapa.iconosUsados.push(TABLA_TIPO[osm].icono);
    }
  }
  mapa.iconosUsados = [...new Set(mapa.iconosUsados)].sort();
  const trazos = extraerTrazos(mapa.iconosUsados, nodesPath);
  const outTipos = idx("--out-tipos");
  const outTrazos = idx("--out-trazos");
  const pesosPath = idx("--pesos");
  const tiposJson = JSON.stringify({ v: 1, tipos: mapa.tipos });
  const trazosJson = JSON.stringify(trazos);
  if (outTipos) fs.writeFileSync(outTipos, tiposJson);
  if (outTrazos) fs.writeFileSync(outTrazos, trazosJson);
  if (pesosPath) {
    const pesos = {
      tipos: medirPesosJson(tiposJson),
      iconosTrazos: medirPesosJson(trazosJson),
      sinCategoria: mapa.sinCategoria,
      sinIcono: mapa.sinIcono,
      iconos: mapa.iconosUsados.length,
    };
    fs.writeFileSync(pesosPath, JSON.stringify(pesos, null, 0) + "\n");
  }
  if (!outTipos && !outTrazos) {
    process.stdout.write(tiposJson);
    const p1 = medirPesosJson(tiposJson);
    const p2 = medirPesosJson(trazosJson);
    console.error(
      "# tipos=" + Object.keys(mapa.tipos).length + " sinCat=" + mapa.sinCategoria + " sinIcono=" + mapa.sinIcono +
        " tiposB=" + p1.crudo + "/" + p1.gzip + " trazosB=" + p2.crudo + "/" + p2.gzip,
    );
  }
  const taxOnce = leerCategoriasDesdeCore();
  for (const row of Object.values(TABLA_TIPO)) validarFila(row, taxOnce);
}