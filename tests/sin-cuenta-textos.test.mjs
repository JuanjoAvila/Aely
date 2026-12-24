#!/usr/bin/env node
/**
 * Textos visibles sin sesión Fuvy (modo local): no pueden prometer nube, sincronización ni
 * envío a «tu cuenta» cuando eso no ocurre sin iniciar sesión. Datos inventados, sin cartera real.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const modulesDir = path.join(root, "src", "modules");

function loadLang() {
  const src = fs.readFileSync(path.join(modulesDir, "01-i18n.js"), "utf8");
  const sandbox = {
    console,
    Intl,
    Math,
    Date,
    JSON,
    Object,
    Array,
    String,
    Number,
    RegExp,
    NF: new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    DISP: { sym: "€", k: 1 },
    SIMPLEMODE: false,
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(src + "\n;globalThis.LANG=LANG;", sandbox, { filename: "src/modules/01-i18n.js" });
  return sandbox.LANG;
}

/** Promesas de nube/sincronización/cuenta remota que no aplican sin sesión. */
const FORBID = [
  /\bnube\b/i,
  /\bcloud\b/i,
  /\bnúvol\b/i,
  /\bnuvol\b/i,
  /sincroniz/i,
  /\bsync\b/i,
  /\bsynced\b/i,
  /a tu cuenta/i,
  /to your account/i,
  /al teu compte/i,
];

function assertSinPromesasNube(LANG, keys, label) {
  for (const lang of ["es", "en", "ca"]) {
    for (const key of keys) {
      const txt = LANG[lang][key];
      assert.ok(txt, `${label} · ${lang} · falta ${key}`);
      for (const re of FORBID) {
        assert.doesNotMatch(txt, re, `${label} · ${lang} · ${key} no debe casar ${re}: «${txt}»`);
      }
    }
  }
}

const FORBID_OB_BANCO = [
  /\bentra\s+solo\b/i,
  /\blogs?\s+itself\b/i,
  /\bllegan\s+solos?\s+del\s+banc/i,
  /\bcome\s+from\s+your\s+bank\b/i,
  /\barriben\s+soles?\s+del\s+banc/i,
  /\bconecta\s+tu\s+banco\s+y\s+entra\b/i,
  /\blink\s+your\s+bank\s+and\s+it\s+logs\b/i,
  /\bconnecta\s+el\s+banc\s+i\s+entra\b/i,
  /\bse\s+apuntan\s+solos\b/i,
  /\blogs?\s+themselves\b/i,
  /\bs'apunten\s+soles\b/i,
];

/* La bienvenida se ve sin cuenta: que los gastos «entran solos» solo se dice con «si conectas tu banco» delante, y la
   pantalla de la cuenta dice que es ella la que deja conectarlo. */
test("bienvenida: lo del banco va con su condición, y la cuenta dice que hace falta", () => {
  const LANG = loadLang();
  const dice = { es: [/^Y si conectas tu banco, /, /conectas tu banco/], en: [/^Connect your bank and /, /connect your bank/], ca: [/^I si connectes el teu banc, /, /connectes el teu banc/] };
  for (const lang of Object.keys(dice)) {
    assert.match(LANG[lang].tt_h2_s, dice[lang][0]);
    assert.match(LANG[lang].tt_h4_s, dice[lang][1]);
  }
  const resto = ["tt_h0_t", "tt_h0_s", "tt_h1_t", "tt_h1_s", "tt_h2_t", "tt_h3_t", "tt_h3_s", "tt_h4_t"];
  assertSinPromesasNube(LANG, resto, "onboarding");
  for (const lang of ["es", "en", "ca"]) for (const key of resto) for (const re of FORBID_OB_BANCO)
    assert.doesNotMatch(LANG[lang][key], re, `onboarding-banco · ${lang} · ${key}: «${LANG[lang][key]}»`);
});

/* El lector solo manda algo si hay cuenta (`handleNotiGasto` sale si no hay dirección con token), y entonces el texto
   del aviso sale del móvil. Es el aviso destacado que pide Play: tiene que decir las dos cosas, no callar el envío. */
test("aviso antes de permiso de notificaciones: dice que hace falta cuenta y que el texto va a ella", () => {
  const LANG = loadLang();
  const dice = { es: [/^Con cuenta/, /solo si tienes cuenta: va a tu cuenta/], en: [/^With an account/, /only if you have an account: it goes to your account/],
    ca: [/^Amb compte/, /només si tens compte: va al teu compte/] };
  for (const lang of Object.keys(dice)) {
    assert.match(LANG[lang].nc_why, dice[lang][0]);
    assert.match(LANG[lang].nc_out, dice[lang][1]);
  }
});

test("pastilla sin conexión: no promete sincronizar al volver", () => {
  const LANG = loadLang();
  assertSinPromesasNube(LANG, ["off_pill"], "off_pill");
});

test("gastos vacíos: no manda a sincronizar", () => {
  const LANG = loadLang();
  assertSinPromesasNube(LANG, ["g_empty_d", "g_empty_period_d"], "g_empty");
});

test("hoja de filtros sin sesión: copy local gv5_fil_local", () => {
  const LANG = loadLang();
  assertSinPromesasNube(LANG, ["gv5_fil_local"], "gv5_fil_local");
  const gastos = fs.readFileSync(path.join(modulesDir, "04-tab-gastos.js"), "utf8");
  assert.match(gastos, /gv5_fil_local/);
  assert.match(gastos, /gv5_fil_nube/);
  assert.match(gastos, /cloud\.session\(\)/);
});
