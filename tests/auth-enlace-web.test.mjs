/* A dónde vuelve el enlace de los correos de entrar y de recuperar la contraseña (22/12/2026). Pedido desde la app
 * volvía a la dirección de la propia app (`capacitor://localhost` en el iPad, `https://localhost` en Android):
 * Supabase no la admite, usaba la suya por defecto y se acababa en una página vieja, sin sitio donde poner la
 * contraseña nueva. Corre el `cloud` de verdad con un SDK de mentira que apunta a dónde pide volver cada correo. */
import fs from "node:fs";
import assert from "node:assert/strict";

const lee = (f) => fs.readFileSync(new URL("../src/modules/" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const trozo = (s, ini, fin) => {
  const a = s.indexOf(ini), b = s.indexOf(fin, a);
  assert.ok(a >= 0 && b > a, "no encuentro «" + ini + "»");
  return s.slice(a, b + fin.length) + "\n";
};
const core = lee("00-core.js"), boot = lee("12-boot.js");
// Quién es la app y cuál es la web lo dice 12-boot; las llamadas y lo que usan, 00-core.
const fuente = trozo(boot, "var _mcNative=false;", "catch(e){}") + trozo(boot, "var _mcOtaBASE=", ";")
  + trozo(core, "function conCaptcha(", "\n})();");
const WEB = new Function(trozo(boot, "var _mcOtaBASE=", ";") + "return _mcOtaBASE;")();

function abre(href, so) {
  const vuelve = {};
  const auth = {
    signInWithOtp: async (o) => { vuelve.entrar = o.options.emailRedirectTo; return {}; },
    resetPasswordForEmail: async (mail, o) => { vuelve.recuperar = o.redirectTo; return {}; },
  };
  const window = { supabase: { createClient: () => ({ auth }) } };
  if (so) window.Capacitor = { isNativePlatform: () => true, getPlatform: () => so };
  const CONFIG = { SUPABASE_URL: "https://nube.invalid", SUPABASE_ANON_KEY: "publica", TURNSTILE_SITE_KEY: "" };
  const cloud = new Function("window", "location", "CONFIG", "mcDatosFetch", fuente + "return cloud;")(window, { href }, CONFIG, null);
  return { cloud, vuelve };
}
async function pide(href, so) {
  const { cloud, vuelve } = abre(href, so);
  await cloud.signIn("uno@example.invalid");
  await cloud.resetPassword("uno@example.invalid");
  return vuelve;
}

assert.match(WEB, /^https:\/\/[^/]+\/.*$/, "la web es una dirección de internet");
for (const [so, href] of [["ios", "capacitor://localhost/"], ["ios", "capacitor://localhost/index.html#x"],
  ["android", "https://localhost/"], ["android", "https://localhost/index.html?a=1#x"]]) {
  const v = await pide(href, so);
  for (const que of ["entrar", "recuperar"]) {
    assert.doesNotMatch(v[que], /localhost/, so + ", " + que + ": el correo no vuelve a la dirección de la app");
    assert.equal(v[que], WEB, so + ", " + que + ": el correo vuelve a la web");
  }
}
for (const [href, sin] of [[WEB, WEB], [WEB + "?a=1#x", WEB + "?a=1"], ["http://127.0.0.1:4173/#x", "http://127.0.0.1:4173/"]])
  assert.deepEqual(await pide(href), { entrar: sin, recuperar: sin }, "en la web se vuelve a donde se estaba");
// La web se muda: su dirección se escribe una vez, en 12-boot.
assert.ok(!core.includes(WEB), "00-core no repite la dirección de la web");
console.log("auth-enlace-web OK");
