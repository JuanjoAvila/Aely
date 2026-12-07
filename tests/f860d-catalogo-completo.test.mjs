#!/usr/bin/env node
/**
 * #860 punto 4 (07/12): «falta la lista gigante de categorías/subcategorías aprobada». Recorre la
 * propuesta ENTERA (handoffs/aely/taxonomia-propuesta.md, secciones A y B: 9 categorías y 141 subs,
 * copiada aquí a propósito: es el contrato aprobado, no lo que haya en el código) y exige que cada
 * una esté en los cuatro sitios: SUBCATS/CATEGORIES (00-core.js), i18n es/en/ca, ingest_logic.ts
 * (altas nuevas) y categorize (ALLOWED). «Préstamos» va como subs de Deudas (decisión taxonomia-impl).
 * Y que se VEN: `catalogoCategorias()` las da todas y Gastos › Categorías tiene la entrada a la hoja.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const rd = (p) => fs.readFileSync(path.join(root, p), "utf8");
const core = rd("src/modules/00-core.js"), i18n = rd("src/modules/01-i18n.js"), gastos = rd("src/modules/04-tab-gastos.js");
const ingest = rd("supabase/functions/_shared/ingest_logic.ts"), catz = rd("supabase/functions/categorize/index.ts");
const cli = loadPureLogicFromFile();
const ev = (x) => vm.runInNewContext(x, cli);

let failed = 0;
function t(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.error(`  ✗ ${name}\n      ${e.message}`); }
}
console.log("f860d-catalogo-completo");

const NUEVAS = ["vivienda", "telefonia", "suscripciones", "juego", "tabaco", "hijos", "donaciones", "autonomo"];
const PRINCIPAL = { prestamos: "deudas" };
const PROPUESTA = {
  vivienda:"alquiler_vivienda hipoteca comunidad trastero",
  telefonia:"movil fibra fijo",
  suscripciones:"streaming_video musica nube software prensa deporte_tv",
  juego:"loterias once apuestas casino",
  tabaco:"estanco vapeo",
  hijos:"guarderia comedor extraescolares juguetes bebe canguro",
  donaciones:"ong iglesia micromecenazgo",
  autonomo:"cuota_reta gestoria coworking material_trabajo col_prof",
  prestamos:"cuota_prestamo financiacion tarjeta_credito intereses_deuda",
  salud:"farmacia dentista optica medico fisio psicologo analisis",
  bares:"cafe restaurante delivery comida_rapida copas",
  ocio:"conciertos museos parques teatro hobbies",
  compras:"electronica libros online cosmetica segunda_mano grandes_almacenes",
  ropa:"ropa_adulto calzado ropa_deporte complementos",
  deporte:"gimnasio equipamiento clases inscripciones esqui",
  viajes:"alojamiento vuelos actividades tren_larga ferry_crucero alquiler_coche",
  transporte:"publico sharing carga_ev carsharing",
  coche:"taller itv lavado ruedas recambios renting",
  hogar:"muebles reformas limpieza bricolaje jardin electrodomesticos mudanza tintoreria envios",
  recibos:"alarma",
  tasas:"irpf ibi notaria",
  mascotas:"veterinario pienso peluqueria_canina guarderia_canina",
  pelu:"barberia estetica depilacion",
  educacion:"cursos material colegio universidad idiomas autoescuela",
  comisiones:"mantenimiento tarjeta descubierto cajero broker cripto_fee divisa",
  seguros:"seg_coche seg_hogar seg_salud seg_vida seg_decesos seg_mascota",
  regalos:"flores celebraciones",
  ingreso:"nomina pension paro ayudas alquiler_cobrado devolucion_hacienda venta_2mano bizum_recibido reembolso intereses_cobrados dividendos facturas premios regalo_recibido gastos_empresa",
};
const pares = Object.entries(PROPUESTA).flatMap(([c, l]) => l.split(" ").map((s) => [PRINCIPAL[c] || c, s]));
const n18 = (k) => (i18n.match(new RegExp("(?<![a-z_])" + k + ":\"", "g")) || []).length;

t("la propuesta son 141 subs", () => assert.equal(pares.length, 141));
t("cada sub cuelga de su principal en SUBCATS", () => {
  const mal = pares.filter(([c, s]) => ev(`resolveSub(${JSON.stringify(c)},${JSON.stringify(s)})`) !== s);
  assert.deepEqual(mal, []);
});
t("cada sub y cada principal tienen nombre en es/en/ca", () => {
  const prin = [...new Set(pares.map((p) => p[0]))];
  const mal = pares.map((p) => "sub_" + p[1]).concat(prin.map((c) => "cat_" + c)).filter((k) => n18(k) < 3);
  assert.deepEqual(mal, []);
});
t("las 8 nuevas: en CATEGORIES, en altas de app y servidor y en ALLOWED", () => {
  const allowed = (catz.match(/const ALLOWED = \[([\s\S]*?)\]/) || [])[1] || "";
  const mal = NUEVAS.filter((c) => ev(`catOf(${JSON.stringify(c)}).id`) !== c || !ingest.includes(`"${c}"`) || !allowed.includes(`"${c}"`));
  assert.deepEqual(mal, []);
});
t("catalogoCategorias() enseña todas las principales y subs de la propuesta", () => {
  assert.equal(typeof cli.catalogoCategorias, "function", "falta catalogoCategorias()");
  const cat = JSON.parse(ev("JSON.stringify(catalogoCategorias())"));
  const m = Object.fromEntries(cat.map((c) => [c.id, c.subs]));
  const mal = pares.filter(([c, s]) => !(m[c] || []).includes(s));
  assert.deepEqual(mal, []);
  assert.ok(!m.bizum, "bizum no se ofrece");
});
t("Gastos › Categorías tiene la entrada «Todas las categorías» a la hoja del catálogo", () => {
  const falta = ['"data-testid":"gastos-cats-todas"', "function GxCatalogo(", "catalogoCategorias()"].filter((x) => !gastos.includes(x));
  assert.deepEqual(falta, []);
});

if (failed) { console.error(`\n${failed} fallo(s)`); process.exit(1); }
