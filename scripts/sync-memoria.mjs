/* Espeja la memoria del agente en `docs/memoria/`, para que TODO lo que sabe una sesión esté
 * también en el repo. Nació el 26/7/2026, después de que una sesión del móvil se gastara medio
 * presupuesto de tokens investigando sobre una rama equivocada: lo que hacía falta para no
 * hacerlo estaba escrito, sí, pero en la memoria local del Claude del PC. Desde el móvil, desde
 * Cursor o desde otra IA, eso no existe.
 *
 * ⚠ EL REPO ES PÚBLICO (GitHub Pages gratis lo exige). Así que esto NO es un copiar y pegar:
 * cada fichero pasa por un filtro que tacha lo que no puede salir de casa (IBAN, correos,
 * teléfonos, rutas de Windows e importes reconocibles). Y si al terminar QUEDA algo que encaja con un
 * patrón sensible, el script ABORTA en vez de publicar: más vale no sincronizar que filtrar.
 *
 * Uso:  npm run memoria        (y `npm run memoria -- --check` para ver si hay deriva, sin escribir)
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const ORIGEN = process.env.AELY_MEMORY_SOURCE || path.join(os.homedir(), ".claude", "projects", "E--Mi-cartera", "memory");
const DESTINO = path.join(process.cwd(), "docs", "memoria");
const CHECK = process.argv.includes("--check");

// Las cifras sin contexto pueden ser versiones, tamaños o tiempos: no son importes por sí solas.
const NUMERO = "[+−±-]?\\s*\\d+(?:[.,'’]\\d+|[ \\u00a0]\\d{3})*(?!\\d|[.,]\\d)";
const MONEDA = "(?:€|\\$|£|EUR\\b|USD\\b|GBP\\b|CHF\\b|JPY\\b|CAD\\b|AUD\\b|euros?\\b|dólares?\\b|libras?\\b)";
const DINERO = new RegExp("(?:" + MONEDA + "\\s*" + NUMERO + "|" + NUMERO + "\\s*" + MONEDA + ")", "gi");
const ETIQUETA = "(?:gastado|gastos?|saldo|presupuesto|importe|comisi[oó]n|ingresos?|ahorro|cuota|deuda|patrimonio|capital[ \\t]+(?:invertido|aportado|social)|beneficio|p[eé]rdidas?|inversi[oó]n|pagado|cobrado|coste|precio|restante|disponible|n[oó]minas?|movimientos?|cargos?|retiradas?)";
const TECNICO = "(?:[KMGT]?i?B|bytes?|px|ms|segundos?|tests?|ficheros?)\\b";
const CIFRA = NUMERO + "(?!\\s*" + TECNICO + ")";
const VALOR = "(?:`" + CIFRA + "`|" + CIFRA + ")";
const CONTEXTO = new RegExp("(\\b" + ETIQUETA + "\\b[ \\t:*_=]*)" + VALOR + "(?:\\s*(?:→|->|⇒|a|–)\\s*" + VALOR + ")*", "gi");
// Horas, duraciones y recuentos pegados a una etiqueta («Saldo: 18:37», «Movimientos: 4 h»): se
// tomaban por importes y se tachaban a medias o abortaban la exportación entera (PR210). Solo
// formas completas que no pueden ser dinero; ni con signo, ni como trozo de una cifra mayor.
const METADATO = /(?<![\p{L}\p{N}_.,:/+−±-]|\p{N}[^\S\r\n])(?:(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?|\d+[ \t]+(?:minutos?|horas?|h)|(?:(\d+)\/)?(\d+)[ \t]+(?:tests?|pruebas?|comprobaciones?|ficheros?))(?![\p{L}\p{N}_]|[.,:/]\p{N})/giu;
const MONEDA_ANTES = new RegExp(MONEDA + "[\\s`*_~]*$", "i");
const MONEDA_DETRAS = new RegExp("^[\\s`*_~]*" + MONEDA, "i");
function apartarMetadatos(txt, reemplazar) {
  // Se aparta el dato, no su párrafo: cualquier otra cifra de alrededor sigue bajo vigilancia.
  // Con una moneda al lado deja de estar claro que no sea dinero, y no se aparta.
  return txt.replace(METADATO, function(dato, hechas, total, offset, original) {
    // «23/23 pruebas» es un recuento; «843/7 pruebas» no puede serlo y podría esconder una cifra.
    const ambiguo = Number(hechas || 0) > Number(total || 0) || MONEDA_ANTES.test(original.slice(0, offset)) || MONEDA_DETRAS.test(original.slice(offset + dato.length));
    return ambiguo ? dato : reemplazar(dato);
  });
}
function importes(txt) {
  // Marca que no esté ya en el texto: al reponer, cada hueco recupera su dato en orden.
  let marca = "\uE000";
  while (txt.includes(marca)) marca += "\uE000";
  return txt.split("\n").map(function(linea) {
    const apartados = [];
    linea = apartarMetadatos(linea, function(dato) { apartados.push(dato); return marca; });
    const financiero = new RegExp("\\b" + ETIQUETA + "\\b", "i").test(linea) || new RegExp(MONEDA, "i").test(linea);
    linea = linea.replace(DINERO, "<importe>").replace(CONTEXTO, "$1<importe>");
    // Un delta con signo en la misma frase permite reconstruir el importe tachado.
    if (financiero) linea = linea.replace(new RegExp("(?<![\\w.,])(?:[+−±-]\\s*)" + CIFRA, "g"), "<importe>");
    return linea.split(marca).map(function(trozo, i) { return i ? apartados[i - 1] + trozo : trozo; }).join("");
  }).join("\n");
}
function cifraFinancieraResidual(txt) {
  // No reutilizar CONTEXTO: un formato que no sabemos tachar debe impedir la exportación,
  // no pasar porque el detector tenga el mismo hueco. Un salto Markdown no termina la frase;
  // <importe> conserva el contexto de moneda. Las excepciones técnicas exigen unidad o rótulo.
  // Capital aislado también activa el rechazo: su ambigüedad no debe permitir una fuga.
  // Es deliberadamente conservador; no hace falta reconstruir etiquetas compuestas de enlaces.
  const financiero = new RegExp("\\b" + ETIQUETA + "\\b|\\bcapital\\b|" + MONEDA + "|<importe>", "i");
  const tecnico = new RegExp("(?<![\\w.,])\\d+(?:[.,]\\d+)?[ \\t]*" + TECNICO, "gi");
  const referencias = /\b(?:versi[oó]n[ \t]+v?\d+(?:\.\d+)+|SHA[ \t]+[a-f\d]{7,64})\b/gi;
  // Con sólo versión/SHA rotulados abortaban 74 de los ficheros de memoria (29/11/2026) por
  // números que no pueden ser dinero. Cada forma de aquí es imposible como importe; lo que
  // no encaje EXACTO sigue abortando (el filtro es de privacidad: ante la duda, no sale).
  const formasNoImporte = new RegExp([
    // Versión de tres o más tramos (4.26.269) o con «v»; no un millar «1.234.567».
    "(?<![\\w.,])v?\\d+\\.(?!\\d{3}\\.\\d{3}(?!\\d))\\d{1,3}\\.\\d+(?:\\.\\d+)*(?![\\w]|[.,]\\d)",
    "(?<![\\w.,])v\\d+(?:\\.\\d+)+(?![\\w]|[.,]\\d)",
    // SHA suelto: hexadecimal de 7 a 40 con al menos una letra (un importe no lleva letras).
    "\\b(?=[a-f\\d]{7,40}\\b)(?=[a-f\\d]*[a-f])[a-f\\d]*\\d[a-f\\d]*\\b",
    // Fechas ISO y d/m(/aa), y horas hh:mm(:ss) con rangos válidos.
    // (con hora del frontmatter: 2026-09-24T19:19:19.530Z).
    "(?<![\\w.,/-])\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])(?:T\\d{2}:\\d{2}(?::\\d{2}(?:\\.\\d+)?)?Z?)?(?![\\w]|[.,]\\d)",
    "(?<![\\w.,/])(?:0?[1-9]|[12]\\d|3[01])\\/(?:0?[1-9]|1[0-2])(?:\\/(?:\\d{4}|\\d{2}))?(?![\\w/]|[.,]\\d)",
    "(?<![\\w.,:])(?:[01]?\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?(?![\\w:]|[.,]\\d)",
    // Contadores con unidad que nunca es dinero («174 de 185 gestos» no: sólo número+unidad).
    "(?<![\\w.,])\\d+(?:[.,]\\d+)?[ \\t]*(?:fps|frames?|fotogramas?|gestos?|filas?|veces|min|minutos?|h|horas?|s|d[ií]as?|semanas?|años?|intentos?|tandas?|betas?|commits?|l[ií]neas?|hojas?|chats?|subagentes?|agentes?|pares|pruebas|specs?|mutaciones|zonas|pasos|letras|errores|×)(?![\\p{L}\\d])",
    // Ordinales de lista y de título Markdown al principio de línea («1. », «## 💡 4.»).
    "^[ \\t]*(?:>[ \\t]*)*(?:#+[ \\t]+|[-*+][ \\t]+)?(?:[^\\p{L}\\p{Nd}\\s€$£]+[ \\t]*)?\\d{1,2}(?:\\.\\d{1,2})*[.)](?=[ \\t]+\\D)",
    // Ficheros con línea (`11-app-main.js:1453`) y enlaces de wiki ([[traspaso-2026-10-21]]).
    "(?<=\\.(?:js|mjs|ts|html|json|md|java|kt|gradle|ya?ml|sql))(?::\\d+)+",
    "\\[\\[[^\\]\\r\\n]+\\]\\]",
    // Módulos de src/ («00-core.js», «11-app-main:1453») y sellos del canal (20260907T170128Z).
    "(?<![\\w.,])\\d{2}-[a-z][\\w-]*(?:\\.m?js)?(?::\\d+)*(?![\\w])",
    "(?<![\\w.,])\\d{8}T\\d{6}Z",
    // Porcentajes y migraciones de la BD («91 %», «migración 0027», «migraciones 0028-0030»).
    "(?<![\\w.,])\\d+(?:[.,]\\d+)?[ \\t]?%",
    "\\bmigraci(?:ón|on|ones)[ \\t]+\\d{4}(?:[ \\t]*[-–][ \\t]*\\d{4})?(?![\\w])",
  ].join("|"), "gimu");
  // Rótulos de seguimiento: PR 202, #61, APK 40, versionCode 28, beta .42, INC-0210-02, FIN-25,
  // §5.3. Distingue mayúsculas a propósito: con «i», «saldo-500» pasaría por un INC-0210.
  const rotulos = /(?:\b(?:PRs?|APK|versionCode|alpha|beta|tanda|ronda|commit|issue)[ \t]*#?[ \t]*\.?|\b[A-Z]{2,5}-|#|§[ \t]*)\d+(?:[.-]\d+)*(?![\w]|[.,]\d)/gu;
  // Identificador de código (e2e, registro131, beta-4-12-0-23-rechazo, relevo-2026-09-16):
  // empieza por letra y la cifra va pegada a una letra, seguida de más letras o es una fecha.
  // «saldo500», «saldo-500» o «EUR1500» no cuentan.
  const identificador = /(?<![\p{L}\p{Nd}_.,])[\p{L}_][\p{L}\p{Nd}_-]*\p{Nd}[\p{L}\p{Nd}_-]*/gu;
  const pegadoAImporte = new RegExp("(?:^|[-_])(?:" + ETIQUETA + "|eur|usd|gbp|chf|jpy|cad|aud|euros?)[-_]?\\d", "i");
  function sinFormasNoImporte(s) {
    return s.replace(formasNoImporte, "").replace(rotulos, "").replace(identificador, function(m) {
      const codigo = /[\p{L}_]\p{Nd}/u.test(m) || /\p{Nd}[\p{Nd}_-]*\p{L}/u.test(m) || /-(?:19|20)\d{2}-\d{2}(?:-\d{2})?$/.test(m);
      return codigo && !pegadoAImporte.test(m) ? "" : m;
    });
  }
  const parrafos = txt.split(/\r?\n(?:[ \t]*(?:>[ \t]*)?\r?\n)+/);
  let pendiente = false;
  return parrafos.some(function(parrafo) {
    // Esta vista conservadora reconoce el vocabulario existente tras marcado o continuidad;
    // no es un parser Markdown. Ni delimitadores, destinos de enlaces ni cifras se borran del
    // cuerpo exportado o del residual: una URL con números también puede provocar rechazo.
    const lectura = parrafo.replace(/\\(?=\r?\n)/g, "")
      .replace(/\r?\n[ \t]*(?:>[ \t]*|[-*+][ \t]+)*/g, " ")
      .replace(/[`*_~]/g, "").replace(/[\[\]()]/g, " ")
      .replace(/[\p{White_Space}\uFEFF]+/gu, " ");
    // El prefijo del teléfono ya tachado es constante, no una cifra que pueda reconstruirse.
    const residual = sinFormasNoImporte(apartarMetadatos(parrafo, function() { return " "; }).replace(tecnico, "").replace(referencias, "").replace(/\+34 ··· ··· ···/g, ""));
    // Una etiqueta sin valor puede continuar tras una línea vacía (revisión 6/10).
    // Solo el párrafo inmediatamente siguiente hereda esa deuda, y solo si empieza con
    // una cifra: títulos, prosa nueva y rótulos técnicos no arrastran contexto financiero.
    const continuacion = pendiente && /^[ \t]*(?:>[ \t]*|["'“”‘’][ \t]*)*[+−±-]?[ \t]*\p{Decimal_Number}/u.test(lectura);
    // Un enlace que rotula sólo la etiqueta sigue dejando el valor pendiente. Su destino
    // se reconoce como envoltorio terminal, sin quitarlo del payload ni del residual.
    const etiquetaEnlazada = new RegExp("\\[[ \\t]*(?:" + ETIQUETA + "|capital)[ \\t]*\\]\\([^\\r\\n]*\\)[ \\t]*$", "i")
      .test(parrafo.replace(/[`*_~]/g, "").trim());
    // Una hora o un recuento no son el valor que esperaba la etiqueta: «Saldo: 18:37.» sigue
    // debiendo su cifra al párrafo siguiente, y un párrafo que solo trae la hora no la salda.
    const sinDatos = apartarMetadatos(parrafo, function() { return "\uE000"; });
    const acabaEnDato = /\uE000[^\p{L}\p{N}]*$/u.test(sinDatos);
    const soloDatos = acabaEnDato && !/[\p{L}\p{N}]/u.test(sinDatos);
    // También sobre el original: al quitar el marcado, «Saldo**18:37» queda pegado y no se reconoce.
    const dinero = financiero.test(lectura) || financiero.test(parrafo);
    pendiente = (pendiente && soloDatos) || dinero && (acabaEnDato || etiquetaEnlazada || new RegExp("(?:\\b" + ETIQUETA + "\\b|\\bcapital\\b|\\b(?:en|de|por)|[:=])[ \\t]*$", "i").test(lectura.trim()));
    return (dinero || continuacion) && /\p{Decimal_Number}/u.test(residual);
  });
}
function rutas(txt) {
  // Desde docs/memoria el enlace público sigue siendo útil, sin revelar el checkout del PC.
  txt = txt.replace(/(\[[^\]\n]*\]\()\s*<?(?:\.\.[\\/])*(?:file:\/\/\/)?([a-z]:[\\/][^)\n>]+)>?(\))/gi, function(_, abre, local, cierra) {
    const normal = local.replace(/\\/g, "/").trim();
    const docs = normal.match(/\/docs\/([^?#]+)([?#].*)?$/i);
    const relativo = docs && !docs[1].split("/").includes("..") ? "../" + docs[1] + (docs[2] || "") : "<ruta-local>";
    return abre + (relativo.includes(" ") ? "<" + relativo + ">" : relativo) + cierra;
  });
  return txt.replace(/(?:file:\/\/\/)?\b[a-z]:[\\/][^\r\n`"'<>()[\]]*/gi, "<ruta-local>")
    .replace(/\\\\[^\s\\]+\\[^\r\n`"'<>()[\]]*/g, "<ruta-local>");
}
/* Lo que se tacha, y por qué. El orden importa: lo más específico primero. */
const FILTROS = [
  [/^[ \t]*originSessionId\s*:[^\r\n]*(?:\r?\n|$)/gmi, "", "sesión local"],
  [/\bES\d{22}\b/g, "ES·· ···· ···· ···· ···· ····", "IBAN"],
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "···@···", "correo"],
  [/\+34\s?\d{9}\b/g, "+34 ··· ··· ···", "teléfono"],
  // El token de ingest acabó publicado en docs y el espejo lo volvía a sacar de la memoria
  // local (2026-12-02). Cualquier `?token=` o `INGEST_TOKEN = …` con valor real sale tachado.
  [/([?&]token=)(?!<)[A-Za-z0-9_-]{6,}/g, "$1<INGEST_TOKEN>", "token de ingest"],
  [/(INGEST_TOKEN\s*[=:]\s*`?)(?!<)[A-Za-z0-9_-]{6,}/g, "$1<INGEST_TOKEN>", "token de ingest"],
];
/* Red de seguridad: si algo de esto sobrevive al filtro, no se publica nada. */
const PROHIBIDO = [
  [/^[ \t]*originSessionId\s*:/mi, "metadatos de sesión local"],
  [/\bES\d{22}\b/, "un IBAN"],
  [/[?&]token=(?!<)[A-Za-z0-9_-]{6,}|INGEST_TOKEN\s*[=:]\s*`?(?!<)[A-Za-z0-9_-]{6,}/, "un token de ingest"],
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/, "un correo"],
  [/\bES(?:[ -]*\d){22}\b/, "un IBAN separado"],
  [/\+34(?:[^\S\r\n]|[.-])*(?:\d(?:[^\S\r\n]|[.-])*){9}(?!\d)/, "un teléfono separado"],
  [/\b[a-z]:[\\/]|\\\\[^\s\\]+\\/i, "una ruta absoluta de Windows"],
  [new RegExp("(?:" + MONEDA + "\\s*" + NUMERO + "|" + NUMERO + "\\s*" + MONEDA + ")", "i"), "un importe con moneda"],
  [new RegExp("\\b" + ETIQUETA + "\\b[ \\t:*_=]*" + CIFRA, "i"), "un importe con contexto financiero", true],
  [new RegExp("\\b" + ETIQUETA + "\\b[^\\r\\n]*(?<![\\w.,])[+−±-]\\s*" + CIFRA, "i"), "una variación con contexto financiero", true],
  // Recibe el texto entero: necesita ver si un párrafo empieza por cifra, y aparta él los datos.
  [cifraFinancieraResidual, "una cifra sin sanear en un párrafo financiero", true],
];

const CABECERA = (nombre) => `<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (${nombre}). Se regenera con \`npm run memoria\`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en \`src/\`.

`;

if (!fs.existsSync(ORIGEN)) {
  console.log("sync-memoria: no hay memoria local en " + ORIGEN + " — nada que espejar.");
  process.exit(0);
}

const todos = fs.readdirSync(ORIGEN).filter((f) => f.endsWith(".md")).sort();
/* Los relevos superados (`traspaso-*.md`) NO se espejan, salvo el último de
   `traspaso-coordinacion-*` (el vigente, el que «manda» según MEMORY.md). Son historia llena de
   contadores y cifras de una ronda ya cerrada: el espejo público es para lo que una sesión
   necesita saber HOY, y reescribir cientos de cifras técnicas los dejaba ilegibles sin que el
   filtro tuviera por qué relajarse (2026-11-29). El nombre ordena por fecha, así que el último
   del sort es el más reciente. */
const ultimoCoord = todos.filter((f) => f.startsWith("traspaso-coordinacion-")).pop();
const excluidos = todos.filter((f) => f.startsWith("traspaso-") && f !== ultimoCoord);
const ficheros = todos.filter((f) => !excluidos.includes(f));
let tachados = 0, escritos = 0, deriva = [];
const preparados = [];

for (const f of ficheros) {
  let txt = fs.readFileSync(path.join(ORIGEN, f), "utf8");
  for (const [re, por, que] of FILTROS) {
    const antes = txt;
    txt = txt.replace(re, por);
    if (txt !== antes) { tachados++; if (!CHECK) console.log(`  · ${f}: tachado ${que}`); }
  }
  for (const [filtro, que] of [[rutas, "ruta de Windows"], [importes, "importe"]]) {
    const antes = txt;
    txt = filtro(txt);
    if (txt !== antes) { tachados++; if (!CHECK) console.log(`  · ${f}: tachado ${que}`); }
  }
  // MEMORY.md enlaza a los relevos excluidos: se avisa en vez de dejar enlaces rotos.
  if (f === "MEMORY.md" && excluidos.length) txt += "\n\n> Nota del espejo: los relevos `traspaso-*` superados (" + excluidos.length + ") no se espejan; solo el vigente. Los enlaces a ellos no existen aquí.\n";
  const nuevo = CABECERA(f) + txt;
  for (const [detector, que, soloCuerpo] of PROHIBIDO) {
    // El nombre y el aviso generados no dan contexto financiero al cuerpo, pero también se
    // comprueban para los patrones de identidad/ruta/moneda: no ocultar una fuga en la cabecera.
    const contenido = soloCuerpo && typeof detector !== "function" ? apartarMetadatos(txt, function() { return "<metadato>"; }) : soloCuerpo ? txt : nuevo;
    if (typeof detector === "function" ? detector(contenido) : detector.test(contenido)) {
      console.error(`\n✕ sync-memoria ABORTA: en ${f} sigue habiendo ${que} después del filtro.`);
      console.error("  Arréglalo en el filtro o en la memoria antes de sincronizar. NO se ha escrito nada.");
      process.exit(1);
    }
  }
  const salida = path.join(DESTINO, f);
  const previo = fs.existsSync(salida) ? fs.readFileSync(salida, "utf8") : null;
  /* Comparar SIN los \r (2026-09-10). El espejo se escribe con LF, pero Git en Windows lo saca
     con CRLF al hacer checkout, así que en un worktree recién creado los 46 ficheros salían
     «desfasados» y `memoria-espejo` era ROJO sin que nadie hubiera tocado la memoria: el mismo
     commit daba verde en el checkout principal (escrito por este script) y rojo en el worktree.
     Un guardián que se pone rojo solo por dónde estás trabajando enseña a ignorar los rojos, que
     es peor que no tenerlo. Se compara el contenido; el salto de línea no es contenido.
     Escribir se sigue escribiendo con LF, sin tocar. */
  const mismo = (a, b) => a !== null && a.replace(/\r\n/g, "\n") === b.replace(/\r\n/g, "\n");
  if (!mismo(previo, nuevo)) {
    deriva.push(f);
    preparados.push({ salida, nuevo });
  }
}
// Ninguna escritura ni borrado precede a la validación del último documento (PR134).
const sobrantes = fs.existsSync(DESTINO) ? fs.readdirSync(DESTINO).filter((f) => f.endsWith(".md") && !ficheros.includes(f)) : [];
// Un fichero borrado de la memoria también se va del espejo: si no, el repo miente hacia arriba.
for (const f of sobrantes) deriva.push(f + " (sobra)");

if (CHECK) {
  if (deriva.length) { console.error("✕ el espejo de la memoria está desfasado: " + deriva.join(", ") + "\n  Ejecuta `npm run memoria`."); process.exit(1); }
  console.log("✓ docs/memoria/ al día (" + ficheros.length + " ficheros)");
} else {
  fs.mkdirSync(DESTINO, { recursive: true });
  for (const { salida, nuevo } of preparados) { fs.writeFileSync(salida, nuevo); escritos++; }
  for (const f of sobrantes) { fs.unlinkSync(path.join(DESTINO, f)); escritos++; }
  console.log(`✅ docs/memoria/: ${ficheros.length} ficheros, ${escritos} actualizados, ${tachados} tachones de datos personales.`);
}
