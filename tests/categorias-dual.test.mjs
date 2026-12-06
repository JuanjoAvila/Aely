#!/usr/bin/env node
/**
 * LA APP Y EL SERVIDOR TIENEN QUE PONER LA MISMA CATEGORÍA.
 *
 * `autoCategory()` (cliente) y `categorizar()` (`ingest_logic.ts`) son la MISMA regla escrita dos
 * veces, con ~700 palabras clave cada una. Si una compra entra por notificación la clasifica el
 * servidor; si la apunta él a mano, o la reclasifica la app, la clasifica el cliente. Cuando las
 * dos listas derivan, el mismo comercio acaba en dos cajones según por dónde entró — y él lo ve
 * como «la app se inventa las categorías».
 *
 * Es exactamente la familia del bug de los 965 €: dos implementaciones de una regla y un test que
 * solo mira una. Ya nos mordió el 2026-09-08 con el cajero.
 *
 * NO comprueba una lista fija de comercios, que envejece y no cubre lo que se añada mañana:
 * SACA todas las palabras clave del propio fichero del servidor y exige la misma respuesta a los
 * dos lados. Así, añadir una clave a un solo sitio pone el test en rojo solo.
 *
 * El espejo correcto es `categoryOfNewMerchant`, no `autoCategory`: el servidor solo clasifica
 * ALTAS NUEVAS, y el cliente detecta ahí cosas (la retirada de cajero) que a propósito NO detecta
 * en `autoCategory`, para no recategorizarle el histórico. Ver 4.19.10.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = fs.readFileSync(path.join(root, "supabase/functions/_shared/ingest_logic.ts"), "utf8");
const js = transformSync(src, { loader: "ts", format: "esm" }).code;
const { categorizar } = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
const cli = loadPureLogicFromFile();

let failed = 0;
function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.error(`  ✗ ${name}\n      ${e.message}`); }
}

console.log("categorias-dual");

/** Todas las cadenas de palabra clave que cita el fichero del servidor. */
const CLAVES = [...new Set((src.match(/"[a-z0-9 áéíóúñ\-]{3,}"/g) || []).map((s) => s.slice(1, -1)))];

t("se han encontrado las palabras clave del servidor", () => {
  assert.ok(CLAVES.length > 200, `solo ${CLAVES.length} claves: ¿ha cambiado el formato del fichero?`);
});

t("★ ninguna palabra clave se clasifica distinto en la app y en el servidor", () => {
  const dif = [];
  for (const m of CLAVES) {
    const app = cli.categoryOfNewMerchant(m);
    const srv = categorizar(m);
    if (app !== srv) dif.push(`«${m}» → app=${app} · servidor=${srv}`);
  }
  assert.deepEqual(dif, [],
    "la regla está escrita dos veces y han derivado; añade la clave al lado que falta");
});

t("y tampoco los comercios de verdad que ya nos han dado guerra", () => {
  /* Casos reales del histórico del proyecto, por si el barrido de claves no los pilla:
     «Barcelona» no puede caer en bares por el substring «bar» (bug Kinepolis 2026-07-17), y
     «Douglas» a secas estaba solo en la lista del servidor (encontrado 2026-09-08). */
  const casos = ["Barcelona", "Bar Manolo", "Kinepolis", "DOUGLAS", "Douglas Perfumerias",
    "Mercadona", "ChatGPT", "RETIRADA CAJERO 4B", "Movimiento", "",
    // 2026-09-11: «barcelo» (la cadena de hoteles) casaba dentro de BARCELONA, y él vive ahí.
    "AIGUES DE BARCELONA", "Taxi Barcelona", "Hotel Barcelo Sants", "Mercadona Barcelona"];
  const dif = [];
  for (const m of casos) {
    const app = cli.categoryOfNewMerchant(m);
    const srv = categorizar(m);
    if (app !== srv) dif.push(`«${m}» → app=${app} · servidor=${srv}`);
  }
  assert.deepEqual(dif, []);
});

t("★ una MARCA que es el principio de una palabra corriente solo vale entera", () => {
  /* Medido con sus gastos reales de septiembre (2026-09-11): «AIGUES DE BARCELONA» salía como
     VIAJE, y «Taxi Barcelona» también. Culpa de «barcelo» —la cadena de hoteles Barceló— casando
     dentro de BARCELONA. Él vive en Barcelona, así que le afectaba a todo lo que llevara la ciudad
     en el nombre y no lo hubiera pillado antes otra regla.
     `KW_PALABRA` manda esos términos por el camino de límite de palabra que ya usaban «bar» o
     «bus». Aquí se comprueban las dos mitades: que la ciudad deja de robar, y que la CADENA sigue
     casando — un arreglo que rompa lo segundo no es un arreglo. */
  const debe = [
    ["AIGUES DE BARCELONA", "agua"],
    ["Aigües de Barcelona", "agua"],
    ["Taxi Barcelona", "transporte"],
    ["Parking Barcelona", "parking"],
    ["Mercadona Barcelona", "super"],
    // Y la cadena de hoteles, que es para lo que estaba la palabra:
    ["Hotel Barcelo Sants", "viajes"],
    ["Barcelo Raval", "viajes"],
    ["BARCELO HOTEL GROUP", "viajes"],

    /* Las tres que salieron buscando la MISMA forma (Cursor, 11/9), todas medidas antes de
       tocarlas. La de `saba` es la más fea de esta casa: es a la vez el aparcamiento SABA y el
       banco de su familia, así que «Transferencia a banco Sabadell» salía como PARKING. */
    ["Transferencia a banco Sabadell", "otros"],
    ["CaixaBank Sabadell", "otros"],
    ["BSABADELL", "otros"],
    ["SABA Aparcamientos", "parking"],       // y el aparcamiento sigue siendo aparcamiento
    ["Tienda Zaragoza", "otros"],
    ["ZARA", "compras"],                     // Zara entera, la de siempre
    ["Zara Home", "compras"],
    ["Hospitalet de Llobregat", "otros"],
    ["Hospital Clinic", "salud"],            // y el hospital sigue siendo salud

    /* Y dos HUECOS al revés, sacados de contar qué comercios suyos de los últimos 90 días caían en
       «otros» (12/9). El patrón es el mismo de siempre pero en la otra dirección: la palabra
       llevaba un espacio detrás para no pasarse, y así **falla cuando el comercio ACABA en ella**.
         · «Dia» a secas (el supermercado) → la clave era «dia » con espacio. 2 veces en su lista.
         · «FCIA COLLADO PALLARES» → «fcia» es como viene una farmacia en el extracto. */
    ["Dia", "super"],
    ["DIA", "super"],
    ["Dia Sant Boi", "super"],
    ["Compras diarias", "otros"],            // y «dia» no se come «diarias»…
    ["mediodia", "otros"],                   // …ni «mediodía»
    ["FCIA COLLADO PALLARES", "salud"],
    ["Farmacia Central", "salud"],           // la palabra entera sigue funcionando
  ];
  const mal = [];
  for (const [m, esperado] of debe) {
    const v = cli.autoCategory(m);
    if (v !== esperado) mal.push(`«${m}» → ${v} (debería ser ${esperado})`);
  }
  assert.deepEqual(mal, []);
});

t("el histórico NO se toca: autoCategory sigue sin detectar el cajero", () => {
  /* Blindaje de 4.19.10: si esto se rompe, la migración que recategoriza lo que está en «otros»
     le convertiría sus retiradas viejas en traspaso —neutra— y le bajaría meses ya cerrados. */
  assert.equal(cli.autoCategory("RETIRADA CAJERO 4B"), "otros");
  assert.equal(cli.categoryOfNewMerchant("RETIRADA CAJERO 4B"), "traspaso");
});

t("★ los comercios del 19/11 caen en SU categoría, en la app y en el servidor", () => {
  /* La paridad sola no basta: quitar una palabra de los DOS lados, o moverla de lista en los dos,
     dejaba todo en verde (mutantes vivos de la revisión de dinero del 19/11). Aquí va la categoría
     escrita. `hist` es lo que relee el «Otros» guardado (`autoCategory`), que no conoce gasolina. */
  const debe = [
    ["bonarea", "super"], ["bon area", "super"], ["coviran", "super"], ["masymas", "super"], ["hiperdino", "super"],
    ["ametller origen", "super"], ["plusfresc", "super"], ["cash fresh", "super"], ["leclerc", "super"], ["sorli", "super"],
    ["lizarran", "bares"], ["bocatta", "bares"],
    ["waylet", "transporte"], ["cooltra", "transporte"], ["zity", "transporte"], ["free2move", "transporte"], ["yego", "transporte"],
    ["petronor", "gasolina", "transporte"], ["meroil", "gasolina", "transporte"], ["esclatoil", "gasolina", "transporte"],
    ["skyshowtime", "suscripciones", "ocio"], ["vivagym", "deporte", "ocio"], ["viva gym", "deporte", "ocio"], ["altafit", "deporte", "ocio"], ["anytime fitness", "deporte", "ocio"],
    ["holmes place", "deporte", "ocio"], ["go fit", "deporte", "ocio"], ["gofit", "deporte", "ocio"], ["dreamfit", "deporte", "ocio"],
    ["avatel", "telefonia", "recibos"], ["adamo", "telefonia", "recibos"], ["euskaltel", "telefonia", "recibos"], ["telecable", "telefonia", "recibos"], ["catalana occidente", "seguros", "recibos"],
    ["conforama", "hogar"], ["jysk", "hogar"], ["maisons du monde", "hogar"], ["kave home", "hogar"], ["bricor", "hogar"],
    // Como llegan en el extracto.
    ["GO FIT VALLSUREDA", "deporte", "ocio"], ["BONAREA 0123 GUISSONA", "super"], ["E.LECLERC PAMPLONA", "super"],
    /* Y lo que esas palabras NO pueden llevarse (medido contra la base antes de añadirlas): una
       persona, un apellido, otra empresa, la farmacia de la calle y el surtidor del súper. */
    ["Transferencia a Diego Fitó", "otros"], ["Santiago Fita", "otros"], ["CARBON AREA SL", "otros"],
    ["Leclercq Abogados", "tasas"], ["Farmacia Ametller", "salud"],
    ["PETRONOR BILBAO", "gasolina", "transporte"],
    /* El nombre de la cadena no manda sobre el resto del texto, tampoco al releer lo guardado:
       el surtidor es gasolina, el aparcamiento es parking y una operadora no es la aerolínea.
       Con sus contrarios, para que la regla no se lleve el súper ni la aerolínea de verdad. */
    ["BONAREA GASOLINERA GUISSONA", "gasolina"], ["E.LECLERC ESTACION DE SERVICIO", "gasolina"],
    ["LECLERC CARBURANTE", "gasolina"], ["Carrefour gas", "gasolina"],
    ["Parking Leclerc", "parking"], ["PARKING MERCADONA", "parking"], ["Aparcament Bonpreu", "parking"],
    ["ADAMO TELECOM IBERIA", "telefonia", "recibos"], ["Adamo Telecom", "telefonia", "recibos"],
    ["IBERIA LAE", "viajes"], ["Iberia Express", "viajes"], ["Mercadona", "super"], ["Carrefour Market", "super"],
  ];
  const mal = [];
  for (const [m, alta, hist] of debe) {
    const v = [cli.categoryOfNewMerchant(m), categorizar(m), cli.autoCategory(m)];
    const e = [alta, alta, hist || alta];
    if (v.join() !== e.join()) mal.push(`«${m}» → app=${v[0]} · servidor=${v[1]} · histórico=${v[2]} (debería ser ${e.join("/")})`);
  }
  assert.deepEqual(mal, []);
});

console.log(failed ? `\n${failed} fallo(s)` : "\ncategorias-dual: OK");
process.exit(failed ? 1 : 0);
