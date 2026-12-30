#!/usr/bin/env node
/**
 * Ensambla public/index.html desde src/shell.html + src/modules/*.js
 * Fuente editable: src/modules/ (no public/index.html directamente).
 *
 * RELEASE_NOTES (NOTAS-BUNDLE, 2026-09-09): el histórico vive en
 * src/data/release-notes.json → public/release-notes.json. El index solo lleva un
 * array vacío (o un slim de beta si cupiera); la app pide el JSON al abrir Novedades
 * y al montar el panel de beta. Así bajar RELEASE_NOTES_MAX no le vacía la checklist.
 */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { register } from "node:module";
import { fileURLToPath } from "node:url";
import {
  leerReleaseNotesMax,
  leerReleaseNotesJson,
  inyectarReleaseNotesEnJs,
  packReleaseNotesForBundle,
  contarReleaseNotesEnJs,
} from "./release-notes-max.mjs";
import { extraerIdiomasDelBundle } from "./i18n-bundle.mjs";

// Las huellas de beta se calculan ~100 veces sobre los mismos módulos: sin las cachés del hook el build
// tardaba ~145 s en la CI. Tiene que registrarse ANTES de importar beta-revisions (por eso va dinámico).
register("./beta-memo-hook.mjs", import.meta.url);
const { betaNotes, betaDelivery } = await import("./beta-revisions.mjs");

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const order = JSON.parse(fs.readFileSync(path.join(root, "src", "build-order.json"), "utf8"));
const modDir = path.join(root, "src", "modules");

let js = "";
for (const file of order) {
  const p = path.join(modDir, file);
  if (!fs.existsSync(p)) {
    console.error(`Falta módulo: ${file}`);
    process.exit(1);
  }
  js += fs.readFileSync(p, "utf8");
  if (!js.endsWith("\n")) js += "\n";
}

// DSN opcional (CI o local): SENTRY_DSN=https://…@… ingest…
const dsn = (process.env.SENTRY_DSN || "").trim();
if (dsn) {
  js = js.replace(/SENTRY_DSN:\s*""/, `SENTRY_DSN: ${JSON.stringify(dsn)}`);
}

/* Las fuentes no cambian durante el build: se leen una vez. Además de ahorrar disco, devolver siempre la
   MISMA cadena es lo que deja acertar a esas cachés sin comparar medio MB en cada consulta. */
const fuentes = new Map();
const leerFuente = (f) => {
  if (!fuentes.has(f)) fuentes.set(f, fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n"));
  return fuentes.get(f);
};
const allNotes = betaNotes(leerReleaseNotesJson(), leerFuente);
const rnMax = leerReleaseNotesMax(js);
/* El pack del index va VACÍO a propósito: con la ronda 4.19.x entera en slim el gzip
   seguía a 322 KB (>320). El histórico completo baja aparte (release-notes.json) y la
   app lo carga al montar. RELEASE_NOTES_MAX solo limita la UI de Novedades. */
const packed = packReleaseNotesForBundle(allNotes, rnMax);
js = inyectarReleaseNotesEnJs(js, packed);
console.log(`  · RELEASE_NOTES: ${allNotes.length} en JSON · ${contarReleaseNotesEnJs(js)} en index (max UI ${rnMax})`);

const pubNotes = path.join(root, "public", "release-notes.json");
const notesJson=JSON.stringify(allNotes),notesSha=crypto.createHash("sha256").update(notesJson).digest("hex");
const shaMarker='var _rnSha="";';
if(!js.includes(shaMarker)||js.indexOf(shaMarker)!==js.lastIndexOf(shaMarker))throw new Error("Sello de catálogo ausente o ambiguo");
js=js.replace(shaMarker,'var _rnSha="'+notesSha+'";');
fs.writeFileSync(pubNotes, notesJson);
fs.writeFileSync(path.join(root, "public/beta-delivery.json"), JSON.stringify(betaDelivery(allNotes, leerFuente)));
console.log(`  · public/release-notes.json (${(fs.statSync(pubNotes).size / 1024).toFixed(0)} KB, ${allNotes.length} versiones)`);

/* Avisos ya arreglados (orden 69): [{id, v}], lo lee «Tus avisos» (src/lazy/paneles.js). */
fs.writeFileSync(path.join(root, "public", "avisos-resueltos.json"), JSON.stringify(JSON.parse(leerFuente("src/data/avisos-resueltos.json"))));

/* A/B idiomas (4.19.103; es desde recorte-lang 12/12): es/en/ca fuera del index → public/i18n/*.json. La fuente sigue
   con los tres; solo se vacía el JS que entra al bundle (si no, el gzip no baja). */
const i18n = extraerIdiomasDelBundle(js);
js = i18n.js;
console.log(`  · public/i18n/es.json + en.json + ca.json (${i18n.counts.es}/${i18n.counts.en}/${i18n.counts.ca} claves; en el bundle solo las de arranque)`);

/* Asistente de órdenes (#938): intérprete y ejecutor, fuera del index. La app lo pide al preguntar. */
const asistente = ["asistente.js", "asistente-ejecutor.js"].map((f) => fs.readFileSync(path.join(root, "src", "lazy", f), "utf8").trimEnd() + "\n").join("");
fs.writeFileSync(path.join(root, "public", "asistente.js"), asistente);
console.log(`  · public/asistente.js (${(asistente.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* Importador de hojas (recorte-303): se pide al abrirlo desde Ajustes (15-import-hoja.js). */
const importHoja = fs.readFileSync(path.join(root, "src", "lazy", "import-hoja.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "import-hoja.js"), importHoja);
console.log(`  · public/import-hoja.js (${(importHoja.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* «Compartir cartera» (i307): se pide al abrir la hoja desde Ajustes (19-compartir-datos.js). */
const compartirDatos = fs.readFileSync(path.join(root, "src", "lazy", "compartir-datos.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "compartir-datos.js"), compartirDatos);
console.log(`  · public/compartir-datos.js (${(compartirDatos.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* Conversor de monedas (i307): se pide al abrirlo desde Ajustes → Dinero (CurConverterPanel, 10-app-components). */
const conversor = fs.readFileSync(path.join(root, "src", "lazy", "conversor.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "conversor.js"), conversor);
console.log(`  · public/conversor.js (${(conversor.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* Importar el histórico del banco (recorte-312): se pide al abrirlo desde Ajustes (BankHistoryImport, 10-app-components). */
const importBanco = fs.readFileSync(path.join(root, "src", "lazy", "import-banco.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "import-banco.js"), importBanco);
console.log(`  · public/import-banco.js (${(importBanco.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* Copias automáticas (4.26.317): se pide al abrirlas desde Ajustes (AutoBackupsPanel, 10-app-components). */
const copias = fs.readFileSync(path.join(root, "src", "lazy", "copias.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "copias.js"), copias);
console.log(`  · public/copias.js (${(copias.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* La unión de las metas con la nube (26/12): la pide `cloud.pullState` (00-core) y, para abrir una copia, copias.js. */
const metasNube = fs.readFileSync(path.join(root, "src", "lazy", "metas-nube.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "metas-nube.js"), metasNube);
console.log(`  · public/metas-nube.js (${(metasNube.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* Actividad, Privacidad y Sugerencias (4.26.319): se piden al abrirlas (PuertaPanel, 10-app-components). */
const paneles = fs.readFileSync(path.join(root, "src", "lazy", "paneles.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "paneles.js"), paneles);
console.log(`  · public/paneles.js (${(paneles.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* El recorrido de antes de la 4.26.377. Esta app ya no lo pide (es «Conoce Fuvy», en tutoriales.js), pero la 4.26.343 sí,
   aparte. Medido el 26/12/2026: le sirve a una página suya sin service worker al mando; con worker y sello, la 4.26.343
   rechaza las piezas de otra versión y sale «Actualización incompleta» igual. No va en el SHELL de sw.js. Se quita, con src/lazy/tour.js, cuando producción ya no sea la 4.26.343. */
const tour = fs.readFileSync(path.join(root, "src", "lazy", "tour.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "tour.js"), tour);
console.log(`  · public/tour.js (${(tour.length / 1024).toFixed(0)} KB, solo para la 4.26.343)`);
/* «Revisar esta beta» (23/12): solo en el canal beta (BetaReviewPanel, 10-app-components). */
const panelBeta = fs.readFileSync(path.join(root, "src", "lazy", "panel-beta.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "panel-beta.js"), panelBeta);
console.log(`  · public/panel-beta.js (${(panelBeta.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* Modo viaje: la pantalla y el alta (23/12/2026). Las cuentas siguen en 19-viaje.js. */
const viaje = fs.readFileSync(path.join(root, "src", "lazy", "viaje.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "viaje.js"), viaje);
const bizumConcepto = fs.readFileSync(path.join(root, "src", "lazy", "bizum-concepto.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "bizum-concepto.js"), bizumConcepto);
console.log("  bizum-concepto lazy escrito");
console.log(`  · public/viaje.js (${(viaje.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* Compartido: el hogar, «Hogar este mes» y los grupos (23/12/2026). Las cuentas siguen en 08, 10 y 13. */
const compartido = fs.readFileSync(path.join(root, "src", "lazy", "compartido.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "compartido.js"), compartido);
console.log(`  · public/compartido.js (${(compartido.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* «Pregúntame», la hoja y sus respuestas (23/12/2026). El botón y la foto de las cifras siguen en 16-help-assistant. */
const ayuda = fs.readFileSync(path.join(root, "src", "lazy", "ayuda.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "ayuda.js"), ayuda);
console.log(`  · public/ayuda.js (${(ayuda.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* La proyección de Cartera › Inversiones (23/12/2026): la calculadora que se despliega al pie. */
const proyeccion = fs.readFileSync(path.join(root, "src", "lazy", "proyeccion.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "proyeccion.js"), proyeccion);
console.log(`  · public/proyeccion.js (${(proyeccion.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* Los paneles de bróker de «Mis bancos» (25/12/2026): conectar, leer y revisar. La puerta sigue en 06. */
const brokers = fs.readFileSync(path.join(root, "src", "lazy", "brokers.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "brokers.js"), brokers);
console.log(`  · public/brokers.js (${(brokers.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* Los pasos para conectar CaixaBank desde un móvil (26/12/2026). La puerta sigue en 08 (`bancoSale`). */
const bancoPasos = fs.readFileSync(path.join(root, "src", "lazy", "banco-pasos.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "banco-pasos.js"), bancoPasos);
console.log(`  · public/banco-pasos.js (${(bancoPasos.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* La hoja de añadir y editar un recibo por pasos (25/12/2026). La puerta sigue en 14. */
const reciboPasos = fs.readFileSync(path.join(root, "src", "lazy", "recibo-pasos.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "recibo-pasos.js"), reciboPasos);
console.log(`  · public/recibo-pasos.js (${(reciboPasos.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* «Tus recibos», la pantalla de gestionarlos (30/12/2026). La puerta sigue en 14. */
const gestionar = fs.readFileSync(path.join(root, "src", "lazy", "gestionar-recibos.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "gestionar-recibos.js"), gestionar);
console.log(`  · public/gestionar-recibos.js (${(gestionar.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* El informe del mes (23/12/2026): la imagen, su vista previa y guardarla. */
const informe = fs.readFileSync(path.join(root, "src", "lazy", "informe.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "informe.js"), informe);
console.log(`  · public/informe.js (${(informe.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* El cajón de Ajustes (26/12/2026): el panel entero. Se pide al premontar Ajustes en reposo; la puerta `SettingsPanel` sigue en 10. */
const ajustes = fs.readFileSync(path.join(root, "src", "lazy", "ajustes.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "ajustes.js"), ajustes);
console.log(`  · public/ajustes.js (${(ajustes.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* La ardilla que se mueve (i312): voltereta de la carga a su botón de Inicio y gestos allí. */
const ardilla = fs.readFileSync(path.join(root, "src", "lazy", "ardilla.js"), "utf8").trimEnd() + "\n";
fs.writeFileSync(path.join(root, "public", "ardilla.js"), ardilla);
console.log(`  · public/ardilla.js (${(ardilla.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* La despensa: la oferta con su franja, la animación de «Usarlos» y las otras dos ardillas (sus posturas, en public/despensa-*.bin). Se pide solo con el límite agotado (DespensaPuerta, 03-tab-dash).
   Lleva la huella de cada fichero de posturas: con ella se guardan y se comprueban, que no viajan en el paquete firmado. */
const sellos = Object.fromEntries(["triste", "esconde"].map((n) => [n, crypto.createHash("sha256").update(fs.readFileSync(path.join(root, "public", `despensa-${n}.bin`))).digest("hex")]));
const despensa = ["despensa-oferta.js", "despensa.js", "despensa-gestos.js"].map((f) => fs.readFileSync(path.join(root, "src", "lazy", f), "utf8").trimEnd() + "\n").join("").replace("/*SELLOS*/{}", () => JSON.stringify(sellos));
if (!despensa.includes(sellos.triste)) { console.error("despensa-gestos.js sin su marca /*SELLOS*/"); process.exit(1); }
fs.writeFileSync(path.join(root, "public", "despensa.js"), despensa);
console.log(`  · public/despensa.js (${(despensa.length / 1024).toFixed(0)} KB, aparte del bundle)`);

/* El chat de la ardilla: sus cifras, ella, la hoja y las preguntas. Se pide al tocarla (HelpHost, 16-help-assistant). */
const chat = ["chat-cifras.js", "chat-ardilla.js", "chat.js", "chat-preguntas.js", "chat-bajas-puerta.js"].map((f) => fs.readFileSync(path.join(root, "src", "lazy", f), "utf8").trimEnd() + "\n").join("");
fs.writeFileSync(path.join(root, "public", "chat.js"), chat);
console.log(`  · public/chat.js (${(chat.length / 1024).toFixed(0)} KB, aparte del bundle)`);

/* La primera apertura y Ajustes → Tutoriales: el escenario con la ardilla, la guía sobre la app, la bienvenida y la lista. */
const tutoriales = ["tutoriales-ardilla.js", "tutoriales-guia.js", "tutoriales-bienvenida.js", "tutoriales-plan.js", "tutoriales-dinero.js", "tutoriales.js"].map((f) => fs.readFileSync(path.join(root, "src", "lazy", f), "utf8").trimEnd() + "\n").join("");
fs.writeFileSync(path.join(root, "public", "tutoriales.js"), tutoriales);
console.log(`  · public/tutoriales.js (${(tutoriales.length / 1024).toFixed(0)} KB, aparte del bundle)`);

/* «Ver cuáles han subido»: las cuentas, el aviso, sus hojas y qué hacer con lo ahorrado. Aparte del chat: con algo vigilado lo pide App sin abrirlo. */
const bajas = ["chat-bajas.js", "chat-bajas-hoja.js", "chat-mover.js"].map((f) => fs.readFileSync(path.join(root, "src", "lazy", f), "utf8").trimEnd() + "\n").join("");
fs.writeFileSync(path.join(root, "public", "chat-bajas.js"), bajas);
console.log(`  · public/chat-bajas.js (${(bajas.length / 1024).toFixed(0)} KB, aparte del bundle)`);

/* El calendario de suscripciones: las cuentas, la hoja que se pasa y la pantalla. Se pide en reposo (Expenses, 04-tab-gastos). */
const calendario = ["calendario-logica.js", "calendario-hoja.js", "calendario-subs.js"].map((f) => fs.readFileSync(path.join(root, "src", "lazy", f), "utf8").trimEnd() + "\n").join("");
fs.writeFileSync(path.join(root, "public", "calendario-subs.js"), calendario);
console.log(`  · public/calendario-subs.js (${(calendario.length / 1024).toFixed(0)} KB, aparte del bundle)`);

/* Los logos de Suscripciones, Gastos y Recibos: los trazos y la tabla de qué nombre es de quién. Se piden en reposo (marcasCarga, 02-ui-shared). */
const marcas = ["marcas-trazos.js", "marcas.js"].map((f) => fs.readFileSync(path.join(root, "src", "lazy", f), "utf8").trimEnd() + "\n").join("");
fs.writeFileSync(path.join(root, "public", "marcas.js"), marcas);
console.log(`  · public/marcas.js (${(marcas.length / 1024).toFixed(0)} KB, aparte del bundle)`);

/* Motor de categorías de comercios y su catálogo (28/12/2026): fuera del index por el presupuesto de
   tamaño. La fuente vive en supabase/functions/_shared para que el servidor use exactamente la misma. */
const categoriasMotor = ["categorias_catalogo.js", "categorias_motor.js"].map((f) => fs.readFileSync(path.join(root, "supabase", "functions", "_shared", f), "utf8").trimEnd() + "\n").join("");
fs.writeFileSync(path.join(root, "public", "categorias-motor.js"), categoriasMotor);
console.log(`  · public/categorias-motor.js (${(categoriasMotor.length / 1024).toFixed(0)} KB, aparte del bundle)`);
/* Sin red, el movil tiene que tener el catalogo (segunda tanda, 28/12/2026). La portada ya lo nombra,
   pero tests/sw-trozos-sin-red exige que todo lo que nombra este en el SHELL de public/sw.js, que es la
   fuente del service worker. No se toca public/ en el commit: el build lo apunta aqui, una sola vez. */
{
  const swPath = path.join(root, "public", "sw.js");
  const sw = fs.readFileSync(swPath, "utf8");
  const entrada = '"./' + "categorias-motor.js" + '"';
  if (!sw.includes(entrada)) {
    const marca = '"./' + "calendario-subs.js" + '"';
    if (!sw.includes(marca)) { console.error("sw.js sin sitio para categorias-motor.js"); process.exit(1); }
    fs.writeFileSync(swPath, sw.replace(marca, marca + ", " + entrada));
    console.log("  · public/sw.js guarda categorias-motor.js sin red");
  }
}

let shell = fs.readFileSync(path.join(root, "src", "shell.html"), "utf8");
const MARK = "<!--MC_APP_SCRIPT-->";
if (!shell.includes(MARK)) {
  console.error("shell.html sin marcador <!--MC_APP_SCRIPT-->");
  process.exit(1);
}
const parts = shell.split(MARK);
if (parts.length !== 2) {
  console.error("marcador MC_APP_SCRIPT debe aparecer exactamente una vez");
  process.exit(1);
}
shell = parts[0] + js.trimEnd() + parts[1];

const out = path.join(root, "public", "index.html");
fs.writeFileSync(out, shell);
console.log(`✅ public/index.html (${(shell.length / 1024).toFixed(0)} KB, ${order.length} módulos)`);
