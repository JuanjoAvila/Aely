// La tabla nombre → marca (orden 173, 24/12/2026). Un logo equivocado es peor que ninguno: aquí van los nombres que engañan
// (una marca dentro de otra palabra, dos a la vez, la que además es una palabra corriente). Nombres inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";

const read = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
// La `recNorm` de la app, no una copia: si cambia cómo se limpian los nombres, esto se entera.
const norma = "const REC_NORM=new Map();\n" + read("src/modules/08-motor-bank.js").replace(/\r/g, "").match(/^function recNorm\([\s\S]*?^\}/m)[0];
const c = {}; c.window = c;
vm.runInNewContext(norma + "\n" + read("src/lazy/marcas-trazos.js") + "\n" + read("src/lazy/marcas.js"), c);
const logo = (nombre, cat) => c.mcMarcaDe(nombre, cat).marca;
const todos = (l) => l.forEach(([nombre, cat, es]) => assert.equal(logo(nombre, cat), es, `«${nombre}» en ${cat || "ninguna"}`));

test("la marca segura lleva su logo, se escriba como se escriba", () => todos([
  ["Netflix", "suscripciones", "netflix"], ["NETFLIX.COM", "suscripciones", "netflix"], ["nétflix", "ocio", "netflix"], ["Netflix 4K familiar", "suscripciones", "netflix"],
  ["HBO Max", "suscripciones", "hbomax"], ["HBOMAX", "suscripciones", "hbomax"], ["Spotify AB", "suscripciones", "spotify"], ["DAZN", "deporte", "dazn"],
  ["Google YouTube", "suscripciones", "youtube"], ["YouTube Music", "suscripciones", "youtubemusic"], ["Google One", "suscripciones", "google"],
  ["OpenAI ChatGPT", "ia", "openai"], ["Vodafone España S.A.U.", "telefonia", "vodafone"], ["Orange España", "telefonia", "orange"], ["O2", "telefonia", "o2"],
  ["Prime Video", "suscripciones", "primevideo"], ["Amazon Prime Video", "suscripciones", "primevideo"], ["Disney Plus", "suscripciones", "disneyplus"], ["Disney+", "suscripciones", "disneyplus"],
  ["SkyShowtime", "suscripciones", "skyshowtime"], ["Filmin", "suscripciones", "filmin"], ["Amazon Mktplace", "compras", ""],
  ["Movistar Plus+", "suscripciones", "movistar"], ["Apple.com/bill", "suscripciones", "apple"], ["McDonald's", "restaurantes", "mcdonalds"], ["Uber Eats", "restaurantes", "ubereats"],
]));

test("una marca dentro de otra palabra no es esa marca", () => todos([
  ["Metaverse", "ocio", ""], ["Netflixia", "suscripciones", ""], ["Spotifyer", "ocio", ""], ["Pineapple", "super", ""], ["Maximiliano", "otros", ""],
  ["Uberto", "otros", ""], ["Ikeana", "compras", ""], ["Aldina", "super", ""], ["Oranges", "super", ""], ["Steamer", "hogar", ""],
]));

// La tienda, el espectáculo o el estadio llevan el nombre, pero no son la suscripción (verificador, 24/12/2026).
test("Disney, Netflix y Spotify a secas, solo si el nombre no dice nada más", () => {
  ["suscripciones", "compras", "ocio", undefined].forEach((cat) => todos([
    "Disney Store", "DISNEY STORE MADRID", "The Disney Store", "Tienda Disney", "Disney Shop Online", "Botiga Disney", "Disney on Ice", "Viajes Disney", "Mundo Disney", "Disneyland Paris", "Papelería Disney",
    "Netflix Store", "Netflix Shop", "Tienda Netflix", "Spotify Camp Nou", "SPOTIFY CAMP NOU STORE", "PayPal *Disney Store", "HBO Max Store", "Crunchyroll Store", "Tienda DAZN",
  ].map((n) => [n, cat, ""])));
  ["suscripciones", "ocio", undefined].forEach((cat) => todos([
    ["Disney", cat, "disneyplus"], ["DISNEY PLUS", cat, "disneyplus"], ["DISNEYPLUS", cat, "disneyplus"], ["DISNEY+", cat, "disneyplus"], ["Disneyplus.com", cat, "disneyplus"], ["Disney Plus Premium anual", cat, "disneyplus"],
    ["Compra Disney 1234", cat, "disneyplus"], ["PAYPAL *DISNEYPLUS", cat, "disneyplus"], ["Netflix.com", cat, "netflix"], ["NETFLIX.COM LOS GATOS", cat, "netflix"], ["Netflix.com Amsterdam NL", cat, "netflix"], ["Recibo Netflix International B.V.", cat, "netflix"],
    ["PAYPAL *NETFLIX", cat, "netflix"], ["Pago con tarjeta en Netflix", cat, "netflix"], ["Mi parte de Spotify", cat, "spotify"], ["Netflix casa", cat, "netflix"], ["Netflix compartido", cat, "netflix"], ["Spotify AB", cat, "spotify"], ["Spotify P2F4A1B Stockholm", cat, "spotify"], ["SPOTIFY ESPAÑA", cat, "spotify"], ["Spotify Premium Familiar", cat, "spotify"], ["PayPal *Spotify", cat, "spotify"],
    ["PlayStation Store", cat, "playstation"], ["PlayStation Network", cat, "playstation"],
  ]));
});

test("dos marcas en el mismo nombre: ninguna", () => todos([
  ["Netflix Spotify", "suscripciones", ""], ["Vodafone HBO Max", "telefonia", ""], ["DAZN Movistar", "suscripciones", ""], ["Disney Netflix", "suscripciones", ""],
]));

test("pagado con una pasarela, manda lo que se paga", () => todos([
  ["PayPal *Spotify", "suscripciones", "spotify"], ["PAYPAL *NETFLIX", "suscripciones", "netflix"], ["PayPal", "otros", "paypal"], ["PayPal *Zorba Lum", "otros", ""],
  ["Klarna PayPal", "compras", ""],
]));

test("el nombre corto o que además es una palabra, solo sin nada más y donde toca", () => todos([
  ["Max", "suscripciones", "hbomax"], ["Max", "restaurantes", ""], ["Max Zorba", "suscripciones", ""], ["Notion", "suscripciones", "notion"], ["Medium", "compras", ""],
  ["Orange County", "viajes", ""], ["Bar Orange", "bares", ""], ["Orange", "super", ""], ["Apple", "super", ""], ["Fundas Apple", "compras", ""], ["O2 Arena", "ocio", ""],
  ["Café Movistar", "bares", ""], ["Hotel Iberia", "viajes", ""], ["Taller Vodafone", "coche", ""], ["Zara Luminosa", "otros", ""], ["Claude Zorba", "otros", ""],
  ["", "otros", ""], ["·", "otros", ""], ["7", "otros", ""],
]));

test("sin logo, el icono dice qué es; y no pisa una categoría que ya lo dice", () => {
  const icono = (n, k) => c.mcMarcaDe(n, k).icon;
  assert.equal(icono("Prime Video", "suscripciones"), "🎬");
  assert.equal(icono("Revista Faro", "suscripciones"), "📰");
  assert.equal(icono("Gimnasio Norte", "otros"), "🏋️");
  assert.equal(icono("Gimnasio Norte", "deporte"), "");
  assert.equal(icono("Zorba Lum", "otros"), "");
});

test("la marca segura trae su nombre limpio, tenga logo o no; la dudosa, ninguno", () => {
  const nombre = (n, k) => c.mcMarcaDe(n, k).nombre;
  [["OCTOPUS ENERGY ESPAÑA SLU", "luz", "Octopus Energy"], ["Recibo Vodafone España SAU", "telefonia", "Vodafone"], ["HBOMAX", "suscripciones", "HBO Max"], ["Movistar Movistar Plus", "suscripciones", "Movistar Plus+"],
    ["Mercadona", "super", "Mercadona"], ["Bar Orange", "bares", ""], ["Netflix Spotify", "suscripciones", ""], ["Zorba Lum", "otros", ""]]
    .forEach(([n, k, es]) => assert.equal(nombre(n, k), es, n));
});

test("las de cuadro entero traen su fondo primero, para la lista y para el calendario", () => {
  const llenas = ["primevideo", "disneyplus", "skyshowtime", "hbomax", "filmin"].map((id) => c.mcMarcaTrazo(id));
  const [fondo] = new Set(llenas.map((T) => T[3]));
  llenas.forEach((T) => { assert.equal(T[3], fondo); assert.equal(T.length % 2, 0); assert.ok(T.includes("FFFFFF")); });
  assert.notEqual(c.mcMarcaTrazo("netflix")[3], fondo);
});

test("cada logo de la tabla tiene su trazo, y ninguno pide nada a internet", () => {
  c.mcMarcaLogos.forEach((id) => assert.ok(c.mcMarcaTrazo(id)?.length >= 4, "sin trazo: " + id));
  assert.equal(/https?:|url\(|<image|data:/.test(read("src/lazy/marcas-trazos.js")), false);
});
