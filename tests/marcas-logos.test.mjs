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
test("la tienda o el estadio con nombre de suscripción no llevan su logo; el texto del banco no se lo quita a nadie", () => {
  ["suscripciones", "compras", "ocio", undefined].forEach((cat) => todos([
    "Disney Store", "DISNEY STORE MADRID", "The Disney Store", "Tienda Disney", "Disney Shop Online", "Disney on Ice", "Viajes Disney", "Mundo Disney", "Disneyland Paris", "Papelería Disney", "Disney Plus Store", "Disney+ Store", "Disney + Store", "Tienda Disney+", "COMPRA INTERNET Disney",
    "Netflix Store", "Netflix Shop", "Tienda Netflix", "Spotify Camp Nou", "SPOTIFY CAMP NOU STORE", "PayPal *Disney Store", "HBO Max Store", "Tienda DAZN",
  ].map((n) => [n, cat, ""])));
  ["suscripciones", "ocio", undefined].forEach((cat) => [
    ["disneyplus", "Disney", "DISNEY PLUS", "DISNEYPLUS", "DISNEY+", "Disneyplus.com", "DISNEY PLUS, HOOFDDORP, NLD", "COMPRA INTERNET DISNEYPLUS", "Compra Disney 1234", "PAYPAL *DISNEYPLUS", "Disney+ Madrid", "COMPRA INTERNET Disney+", "Recibo Disney+ SEPA", "Disney +, AMSTERDAM, NLD"],
    ["netflix", "Netflix.com", "NETFLIX.COM, AMSTERDAM, NLD", "COMPRA INTERNET NETFLIX.COM", "NETFLIX.COM LOS GATOS", "Recibo Netflix International B.V.", "Pago con tarjeta en Netflix", "Netflix casa", "PAYPAL *NETFLIX"],
    ["spotify", "Spotify AB", "SPOTIFY P0 MADRID ES", "Spotify P2F4A1B Stockholm", "Mi parte de Spotify", "PayPal *Spotify"],
    ["playstation", "PlayStation Store", "PlayStation Network"],
  ].forEach(([es, ...l]) => todos(l.map((n) => [n, cat, es]))));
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
