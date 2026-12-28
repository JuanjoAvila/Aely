/**
 * A/B de idiomas (4.19.103): LANG.en / LANG.ca salen del bundle a public/i18n/*.json.
 * La fuente (01-i18n.js) sigue con los tres idiomas para editar y para i18n-keys;
 * el build los vacía del JS inyectado y escribe los JSON. es se queda en el bundle
 * (idioma por defecto + fallback de t()).
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/** Índice del `}` que cierra el `{` en `openIdx`, respetando strings. */
export function skipBalanced(src, openIdx) {
  if (src[openIdx] !== "{") throw new Error("skipBalanced: se esperaba { en " + openIdx);
  let depth = 0;
  let inStr = null;
  let esc = false;
  for (let i = openIdx; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (c === "\\") { esc = true; continue; }
      if (c === inStr) inStr = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  throw new Error("skipBalanced: llaves sin cerrar desde " + openIdx);
}

/** Carga LANG ejecutando 01-i18n.js en sandbox (mismo truco que i18n-keys). */
export function loadLangFromSource(i18nSrc) {
  const sandbox = {
    console, Intl, Math, Date, JSON, Object, Array, String, Number, RegExp,
    NF: new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    DISP: { sym: "€", k: 1 },
    SIMPLEMODE: false,
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(i18nSrc + "\n;globalThis.LANG=LANG;", sandbox, { filename: "01-i18n.js" });
  if (!sandbox.LANG || !sandbox.LANG.es || !sandbox.LANG.en || !sandbox.LANG.ca) {
    throw new Error("i18n-bundle: el sandbox no expuso LANG.es/en/ca");
  }
  return sandbox.LANG;
}

/**
 * Dentro de `const LANG = { … }`, sustituye la propiedad `en`/`ca` por `{}`.
 * No toca LANG_SIMPLE ni MON_I18N (diccionarios pequeños que se quedan en el bundle).
 */
export function vaciarPropLang(js, lang, contenido) {
  const decl = js.indexOf("const LANG = {");
  if (decl < 0) throw new Error("i18n-bundle: no encuentro const LANG = {");
  const open = js.indexOf("{", decl);
  const close = skipBalanced(js, open);
  const inner = js.slice(open + 1, close);
  const re = new RegExp("(?:^|\\n)(  " + lang + ":)\\{");
  const m = re.exec(inner);
  if (!m) throw new Error("i18n-bundle: no encuentro propiedad " + lang + " en LANG");
  const propOpenInInner = m.index + m[0].lastIndexOf("{");
  const propOpen = open + 1 + propOpenInInner;
  const propClose = skipBalanced(js, propOpen);
  // Conserva la coma que sigue si la hay (ca es la última y suele llevar coma antes del cierre).
  return js.slice(0, propOpen) + (contenido || "{}") + js.slice(propClose + 1);
}

/** Quita todos los `Object.assign(LANG.en|ca, {…});` del JS ensamblado. */
export function quitarAssignsLang(js, lang) {
  const needle = "Object.assign(LANG." + lang + ",";
  let out = "";
  let i = 0;
  while (true) {
    const at = js.indexOf(needle, i);
    if (at < 0) { out += js.slice(i); break; }
    out += js.slice(i, at);
    let j = at + needle.length;
    while (j < js.length && /\s/.test(js[j])) j++;
    if (js[j] !== "{") throw new Error("i18n-bundle: Object.assign(LANG." + lang + ") sin {");
    j = skipBalanced(js, j) + 1;
    while (j < js.length && /\s/.test(js[j])) j++;
    if (js[j] === ")") j++;
    while (j < js.length && /\s/.test(js[j])) j++;
    if (js[j] === ";") j++;
    // Si tras borrar queda una línea en blanco de más, no importa.
    i = j;
  }
  return out;
}

/* recorte-lang (12/12): es también sale a public/i18n/es.json. Era ~124 KiB del index y la única
   vía honesta de bajar del tope (los recortes de CSS y código muerto daban <2 KiB). En el bundle
   solo quedan las claves que hacen falta si la app revienta ANTES de tener el diccionario: la
   pantalla de error tiene que poder decir qué pasa y ofrecer recargar/exportar aunque el JSON
   no haya llegado. Todo lo demás espera a ensureLangPack("es") en el arranque (12-boot). */
/* Lo que estrena esta versión sobre la publicada (4.26.330) va además dentro del index, en castellano (24/12/2026): si la red
   cae justo tras bajar el index, el móvil sigue con los idiomas guardados de la versión anterior, que no tienen estas claves,
   y salían crudas. En inglés y catalán se ve el castellano ese rato. Al subir la siguiente a producción se cambia la lista. */
const ES_ESTRENO = [
  "rp4_mes_pagado", "bk_issue_corto", "bk_issue_corto_sub", "bk_noren",
  "v4_budget_usar", "v4_budget_sug_s", "v4_budget_sug_r", "v4_budget_sug_d",
  "av_title", "av_kw", "av_hint", "av_hint_mov", "av_hint_sin", "av_que", "av_falta", "av_sobra", "av_repetido",
  "av_importe", "av_ajeno", "av_carga", "av_idea", "av_otra", "av_ph", "av_sent", "av_saved", "av_full", "av_mine",
  "av_st_wait", "av_st_sent", "av_st_fixed", "av_ask", "av_yes", "av_no", "av_va", "av_no_va", "cs_titulo",
  "cs_aria", "cs_mes_ant", "cs_mes_sig", "cs_porpagar", "cs_pagado", "cs_proximas", "cs_pagadas", "cs_pagada",
  "cs_aparte", "cs_revisar", "cs_vacon", "cs_yava", "cs_dos", "cs_sinrecibo", "cs_vacia", "cs_anade", "cs_cual",
  "cs_dentro", "cs_elige", "cs_dia", "cs_inc_q", "cs_mas", "cs_ninguna", "cs_llama", "cs_nombre", "cs_s_van",
  "cs_s_ning", "cs_s_nom", "cs_que", "cs_q_sub", "cs_q_sub_d", "cs_q_rec", "cs_q_rec_d", "cs_q_no", "cs_q_no_d",
  "cs_misma", "cs_misma_si", "cs_misma_no", "cs_distintas", "cs_esrecibo", "cs_baja_plan", "cs_s_va", "cs_s_quitada",
  "cs_s_sinpar", "cs_s_sub", "cs_s_rec", "cs_s_no", "cs_s_baja", "cs_s_solo", "cs_s_misma", "cs_l_hoy", "cs_l_pag",
  "cs_l_dentro", "cs_essub", "cat_sinonimos", "err_samepass", "au_newpass_later", "au_roto_title",
  "au_roto_sub", "bank_error_cartera", "nq_t", "nq_q", "nq_q_sal", "nq_conf", "nq_h_e", "nq_h_n", "nq_h_s",
  "nq_ninguna", "nq_si", "nq_no", "nq_si_sal", "nq_no_sal", "nq_ok_si", "nq_ok_no", "nq_ok_sal", "nq_ok_sal_no",
  "nq_f_e", "nq_f_s", "nq_f_no",
  // Y la de la nómina que llega antes (4.26.394).
  "nq_q_ad", "nq_q_ad_n", "nq_ok_ad", "nq_f_ad", "nq_f_ad_no",
];
export const ES_INLINE = ["eb_title", "eb_msg", "eb_reload", "eb_export", "eb_export_fail", ...ES_ESTRENO];

/** Extrae es/en/ca a disco y devuelve el JS sin esos diccionarios (es deja ES_INLINE). */
export function extraerIdiomasDelBundle(js, opts) {
  const i18nPath = path.join(root, "src", "modules", "01-i18n.js");
  const i18nSrc = fs.readFileSync(i18nPath, "utf8");
  const LANG = loadLangFromSource(i18nSrc);
  const outDir = (opts && opts.outDir) || path.join(root, "public", "i18n");
  fs.mkdirSync(outDir, { recursive: true });
  for (const lang of ["es", "en", "ca"]) {
    const file = path.join(outDir, lang + ".json");
    fs.writeFileSync(file, JSON.stringify(LANG[lang]));
  }
  const inline = {};
  for (const k of ES_INLINE) {
    if (typeof LANG.es[k] !== "string") throw new Error("i18n-bundle: falta la clave de arranque es." + k);
    inline[k] = LANG.es[k];
  }
  const MARCA = "var LANG_ES_PARCIAL=false;";
  if (!js.includes(MARCA)) throw new Error("i18n-bundle: no encuentro " + MARCA);
  let next = js.replace(MARCA, "var LANG_ES_PARCIAL=true;");
  for (const lang of ["es", "en", "ca"]) {
    next = vaciarPropLang(next, lang, lang === "es" ? JSON.stringify(inline) : "{}");
    next = quitarAssignsLang(next, lang);
  }
  return {
    js: next,
    counts: {
      en: Object.keys(LANG.en).length,
      ca: Object.keys(LANG.ca).length,
      es: Object.keys(LANG.es).length,
    },
    outDir,
  };
}
