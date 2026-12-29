#!/usr/bin/env node
/* SEGUNDA TANDA (28/12/2026): servicios digitales, marcas españolas y formas del nombre que pidió
   Claude (claude-aely-pieza-20261228004116 y claude-aely-categorias-tanda2-anadido-20261228005414),
   más lo que falló en la mitad de TRABAJO del examen. La mitad reservada no se mira.
   Idempotente. Uso: node tools/categorias/catalogo-tanda2.mjs */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const file = path.join(root, "supabase/functions/_shared/categorias_catalogo.js");
const M = (cat, lista) => Object.fromEntries(lista.map((x) => [x, cat]));
const MARCAS = {
  // Servicios digitales: alojamiento, dominios, nube, almacenamiento, VPN.
  ...M("suscripciones", ["cloudflare", "godaddy", "namecheap", "ionos", "ovh", "ovhcloud", "digitalocean", "hetzner", "hostinger", "siteground", "dinahosting", "arsys", "raiola", "cdmon", "nominalia", "dondominio", "vercel", "netlify", "heroku", "linode", "vultr", "dropbox", "google one", "icloud", "microsoft 365", "office 365", "nordvpn", "expressvpn", "surfshark", "protonvpn", "proton", "wetransfer", "canva", "notion", "zoom", "github", "gitlab", "aws", "amazon web services", "google cloud", "azure"]),
  ...M("ia", ["midjourney", "perplexity", "mistral", "deepseek", "cursor", "openai", "anthropic"]),
  // Supermercados que salían en «otros».
  ...M("super", ["lupa", "suma"]),
  // Gasolineras, también de bajo coste.
  ...M("gasolina", ["petroprix", "ballenoil", "plenergy", "gasexpress", "bonarea energia", "meroil", "petronor", "avia", "repsol e s", "cepsa e s", "galp e s", "shell e s", "bp e s", "moeve e s"]),
  // Luz y gas.
  ...M("luz", ["curenergia", "lucera", "gana energia", "factor energia", "energia xxi", "comercializadora regulada", "endesa energia", "iberdrola clientes", "totalenergies clientes", "holaluz", "podo", "octopus energy", "repsol luz", "naturgy"]),
  ...M("gas", ["nedgia", "nortegas", "madrileña red de gas", "redexis", "gas natural", "naturgy gas", "repsol butano", "butano", "cepsa gas", "endesa gas", "iberdrola gas", "totalenergies gas"]),
  // Aguas.
  ...M("agua", ["aguas de barcelona", "aigues de barcelona", "aqualia", "aguas de valencia", "emasesa", "canal de isabel ii", "aguas de murcia", "emuasa", "aguas dealicante", "aguas de alicante", "global omnium", "aguas de cordoba", "emacsa", "aguas de galicia", "viaqua"]),
  // Transporte público por ciudades.
  ...M("transporte", ["metro bilbao", "metrovalencia", "metro de madrid", "metro madrid", "tmb", "fgc", "rodalies", "renfe", "emt valencia", "emt madrid", "tussam", "tusgsal", "alsa", "bizkaibus", "lurraldebus", "dbus", "auzsa", "emtusa", "guaguas municipales", "titssa", "consorcio de transportes", "crtm", "atm barcelona", "euskotren", "renfe cercanias", "cercanias", "bicing", "bicimad", "valenbisi", "sevici"]),
  // Movilidad.
  ...M("transporte", ["cabify", "uber", "bolt", "free now", "freenow", "lime", "tier", "dott", "voi", "cooltra", "acciona movilidad", "bird", "seat mo", "wic", "blablacar", "amba"]),
  // Bazares.
  ...M("compras", ["bazar", "action", "pepco", "tedi", "tiger", "flying tiger", "ale hop", "alehop", "miniso", "dealz", "normal", "primaprix"]),
};
const P = (cat, tipo, lista) => Object.fromEntries(lista.map((x) => [x, [cat, tipo]]));
const PALABRAS = {
  // Abreviaturas y formas de bares y restaurantes.
  ...P("bares", "bar", ["rte", "rest", "rtte", "rste", "restaur", "restauran", "restaurant", "restaurante", "caf", "cerv", "bodeg", "meson", "fonda", "vermuteria", "frankfurt", "churreria", "asador", "marisqueria", "arroceria", "creperia", "tapas", "tasca", "cerveceria", "bodegueta", "bodega", "gastrobar", "sidreria", "pulperia", "hamburgueseria", "bocateria", "bocadilleria", "pizzeria", "kebab", "sushi", "wok", "braseria", "grill", "taberna", "cantina", "bistro", "bistrot", "brasserie", "cervesseria", "cerveseria", "vermut", "vermuteria", "xurreria", "rostisseria", "hostal restaurante", "meson restaurante", "casa de comidas", "comida casera", "pulperia"]),
  ...P("bares", "bar", ["taberna", "furancho", "marisqueria", "pulperia"]),
  ...P("bares", "bar", ["jatetxea", "sagardotegia", "taberna", "erretegia", "jatetxe"]),
  // Gasolineras por su forma.
  ...P("gasolina", "gasolinera", ["e s", "eess", "ees", "estacion de servicio", "estacio de servei", "gasolindegia", "gasolinera", "area de servicio"]),
  ...P("compras", "bazar", ["bazar", "bazares", "todo a 100", "multiprecio"]),
  ...P("agua", "agua", ["aguas de", "aigues de", "aguas"]),
};
const src = fs.readFileSync(file, "utf8");
const ctx = {}; vm.createContext(ctx); vm.runInContext(src, ctx);
const cat = ctx.FUVY_CATALOGO_CATEGORIAS;
for (const [k, v] of Object.entries(MARCAS)) { cat.marcas[k] = v; if (!cat.tipos[k]) cat.tipos[k] = "lista_propia"; }
for (const [k, v] of Object.entries(PALABRAS)) cat.palabras[k] = v;
const ordena = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
const cabecera = src.slice(0, src.indexOf("(function(g){"));
const cuerpo = "(function(g){\n  g.FUVY_CATALOGO_CATEGORIAS = {\n" +
  ["marcas", "tipos", "palabrasActuales", "palabras"].map((k) => "    " + k + ": " + JSON.stringify(ordena(cat[k]))).join(",\n") +
  "\n  };\n})(typeof globalThis !== \"undefined\" ? globalThis : this);\n";
fs.writeFileSync(file, cabecera + cuerpo);
console.log("marcas", Object.keys(cat.marcas).length, "palabras", Object.keys(cat.palabras).length);
