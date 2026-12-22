#!/usr/bin/env node
/**
 * ANDROID ABRE DEL COLOR DEL TEMA Y, EN EL MÓVIL, DE PIE (#1185, 22/12/2026).
 *
 * Lo primero que se ve al abrir lo pinta Android con un color escrito en la APK, no con el CSS. Quien retoque el fondo de
 * un tema en shell.html, o añada uno, no tiene por qué acordarse de aquel: la app abriría de un color y saltaría a otro.
 * Aquí se comparan, y se mira que la web le diga el tema a la APK sin romperse con las que no lo entienden (72 o antes).
 *
 * Qué tema toca y qué aparato va bloqueado lo prueban LaunchThemeTest.java y ScreenRotationTest.java; de MainActivity solo
 * se puede leer que los use: aquí no hay Android.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP = "android/app/src/main/", JAVA = APP + "java/com/micartera/app/", VALORES = APP + "res/values/";
const SHELL = "src/shell.html", I18N = "src/modules/01-i18n.js", MAIN = JAVA + "MainActivity.java", PLUGIN = JAVA + "MiCarteraPlugin.java", MANIFIESTO = APP + "AndroidManifest.xml";
const disco = (f) => readFileSync(join(raiz, f), "utf8").replace(/\r/g, "");
const xml = (s) => s.replace(/<!--[\s\S]*?-->/g, ""), java = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const luz = (hex) => [1, 3, 5].reduce((s, i, k) => s + [0.2126, 0.7152, 0.0722][k] * parseInt(hex.slice(i, i + 2), 16) / 255, 0);
/** El cuerpo de un método de la clase, sin comentarios. */
const metodo = (s, firma) => { const i = s.indexOf(firma); return i < 0 ? "" : s.slice(i, s.indexOf("\n    }\n", i)); };

/** applyTheme de verdad, con lo que haya instalado en el móvil. Devuelve lo que hizo en la página. */
function aplica(lee, tema, Capacitor) {
  const hecho = {}, meta = { setAttribute: (_, v) => { hecho.meta = v; } };
  const html = { setAttribute: (_, v) => { hecho.tema = v; } };
  const document = { documentElement: html, querySelector: () => meta, getElementById: () => ({ mcViste: () => { hecho.viste = true; } }) };
  const coge = (f, re) => (lee(f).match(re) || [""])[0];
  vm.runInNewContext(coge("src/modules/00-core.js", /^function natPlugin\(\)\{[\s\S]*?^\}/m) + "\n" + coge(I18N, /^function applyTheme\(t\)\{[\s\S]*?^\}/m)
    + "\napplyTheme(tema)", { window: { Capacitor }, document, tema, getComputedStyle: () => ({ getPropertyValue: () => " #123456" }) });
  return hecho;
}
const conPlugin = (MiCartera) => ({ Plugins: { MiCartera } });

async function revisa(lee) {
  const fallos = [], exige = (ok, txt) => { if (!ok) fallos.push(txt); };

  const web = [...(lee(I18N).match(/^const THEMES=.*$/m) || [""])[0].matchAll(/\["(\w+)",/g)].map((m) => m[1]).sort();
  const apk = [...java(lee(JAVA + "LaunchTheme.java")).matchAll(/^\s*[A-Z]+\("(\w+)", R\.style\.(\w+), R\.color\.(\w+), (true|false)\)/gm)];
  exige(web.length > 0 && web.join() === apk.map((m) => m[1]).sort().join(), `LaunchTheme.java conoce ${apk.map((m) => m[1])} y la web tiene ${web}`);
  const colores = xml(lee(VALORES + "colors.xml")), estilos = xml(lee(VALORES + "styles.xml"));
  for (const [, id, estilo, color, claro] of apk) {
    const fondo = (lee(SHELL).match(new RegExp(`html\\[data-theme="${id}"\\]\\{[^}]*?--bg:(#[0-9A-F]{6});`)) || [])[1] || "";
    const suyo = (colores.match(new RegExp(`name="${color}">([^<]*)<`)) || [])[1];
    exige(fondo && suyo === fondo, `${id}: Android abre en ${suyo} y la web en ${fondo}`);
    const cuerpo = (estilos.match(new RegExp(`<style name="${estilo.replace(/_/g, "\\.")}"[^>]*>([\\s\\S]*?)</style>`)) || [])[1] || "";
    const dice = (n) => (cuerpo.match(new RegExp(`name="${n}">([^<]*)<`)) || [])[1];
    exige(dice("windowSplashScreenBackground") === "@color/" + color, `${id}: el estilo de arranque no lleva @color/${color}`);
    exige(dice("android:background") === (id === "green" ? "@drawable/splash" : "@color/" + color), `${id}: el estilo de arranque lleva otro android:background`);
    const esClaro = luz(fondo) > 0.5;
    exige((claro === "true") === esClaro, `${id}: LaunchTheme.java no acierta si el fondo es claro`);
    exige(["StatusBar", "NavigationBar"].every((b) => (dice("android:windowLight" + b) === "true") === esClaro), `${id}: los iconos del móvil no se leen en el arranque`);
  }

  const main = java(lee(MAIN)), crea = metodo(main, "public void onCreate("), pinta = metodo(main, "void pintaTema()"), pon = metodo(main, "void ponTema(");
  exige(/tema = LaunchTheme\.de\(getSharedPreferences\("micartera_tema"[^;]*getString\("tema", null\)\);\s*pintaTema\(\);/.test(crea), "MainActivity no abre con el tema guardado");
  exige(/getWebView\(\)\.setBackgroundColor\(color\)/.test(pinta) && /getWindow\(\)\.setBackgroundDrawable\(new ColorDrawable\(color\)\)/.test(pinta), "MainActivity deja la WebView o la ventana de otro color");
  exige(["Status", "Navigation"].every((b) => pinta.includes(`setAppearanceLight${b}Bars(tema.claro)`)), "MainActivity no cambia los iconos del móvil con el tema");
  exige(/avisaArranque\(\);/.test(metodo(main, "void onPostCreate(")) && !crea.includes("avisaArranque"), "MainActivity no le dice a Android el color en onPostCreate");
  exige(/getSplashScreen\(\)\.setSplashScreenTheme\(tema\.estilo\)/.test(metodo(main, "void avisaArranque()")), "MainActivity no le pasa a Android el estilo del tema");
  exige(/putString\("tema", tema\.id\)\.apply\(\);\s*pintaTema\(\);\s*avisaArranque\(\);/.test(pon), "MainActivity no guarda el tema que le llega");
  exige(/@PluginMethod\s+public void setTheme\(PluginCall call\) \{[\s\S]*?getString\("theme"\)[\s\S]*?\.ponTema\(theme\)/.test(java(lee(PLUGIN))), "el plugin no le pasa el tema a MainActivity");

  const actividad = (xml(lee(MANIFIESTO)).match(/<activity\s[^>]*android:name="\.MainActivity"[^>]*>/) || [""])[0], orienta = metodo(main, "void ponOrientacion()");
  exige(actividad.includes('android:screenOrientation="portrait"'), "AndroidManifest.xml: el móvil puede abrir tumbado");
  exige(["orientation", "screenSize", "smallestScreenSize", "screenLayout"].every((c) => new RegExp(`configChanges="[^"]*\\b${c}\\b`).test(actividad)), "AndroidManifest.xml: girar o desplegar vuelve a abrir la app");
  exige(/ScreenRotation\.soloVertical\(getResources\(\)\.getConfiguration\(\)\.smallestScreenWidthDp, partida\)\s*\? ActivityInfo\.SCREEN_ORIENTATION_PORTRAIT : ActivityInfo\.SCREEN_ORIENTATION_UNSPECIFIED/.test(orienta), "MainActivity no suelta la tableta");
  exige(crea.includes("ponOrientacion();") && metodo(main, "void onConfigurationChanged(").includes("ponOrientacion();"), "MainActivity no mira la orientación al abrir y al desplegar");

  const dichos = [], sueltas = [], suelta = (e) => sueltas.push(e);
  const nueva = conPlugin({ setTheme: async (o) => { dichos.push(o.theme); } });
  const entera = (h, tema) => h.tema === tema && h.meta === "#123456" && h.viste === true;
  exige(entera(aplica(lee, "light", nueva), "light") && entera(aplica(lee, undefined, nueva), "green") && dichos.join() === "light,green", `la web le dice a la APK: ${dichos}`);
  process.on("unhandledRejection", suelta);
  for (const [cual, Capacitor] of [["una APK de antes", conPlugin({ bioAvailable: async () => ({}) })], ["la web", undefined],
    ["un iPhone sin el método", conPlugin({})], ["una APK que falla", conPlugin({ setTheme: () => Promise.reject(new Error("sin actividad")) })]])
    exige(entera(aplica(lee, "blue", Capacitor), "blue"), `con ${cual}, el tema no se aplica entero`);
  await new Promise(setImmediate);
  process.off("unhandledRejection", suelta);
  exige(!sueltas.length, "un fallo de la APK llega a la web como error");
  return fallos;
}

console.log("arranque-android");
assert.deepEqual(await revisa(disco), []);
console.log("  \u2713 cada tema abre en Android de su color, las APK de antes siguen igual y el móvil va de pie");

const cambia = (f, de, a) => { const s = disco(f); assert.equal(s.split(de).length, 2, "mutante sobre fuente real: " + de); return (g) => g === f ? s.replace(de, () => a) : disco(g); };
for (const [nombre, lee, re] of [
  ["la web retoca el fondo de un tema", cambia(SHELL, "--bg:#F2F6F2;", "--bg:#F7F7F2;"), /^light: Android abre en #F2F6F2 y la web en #F7F7F2/],
  ["la APK se aparta de la web", cambia(VALORES + "colors.xml", '"arranque_azul">#0A1320', '"arranque_azul">#0A1330'), /^blue: Android abre/],
  ["un tema nuevo que la APK no conoce", cambia(I18N, '["blue","Azul"', '["rosa","Rosa","#FFC0CB"],["blue","Azul"'), /la web tiene .*rosa/],
  ["un estilo con el color de otro", cambia(VALORES + "styles.xml", '"windowSplashScreenBackground">@color/arranque_cyber', '"windowSplashScreenBackground">@color/arranque_azul'), /^cyber: el estilo/],
  ["se pierde el estilo de un tema", cambia(VALORES + "styles.xml", "NoActionBarLaunch.Oscuro", "NoActionBarLaunch.Negro"), /^dark: el estilo/],
  ["la hora en blanco sobre claro", cambia(VALORES + "styles.xml", '"android:windowLightStatusBar">true', '"android:windowLightStatusBar">false'), /^light: los iconos/],
  ["la hora en blanco al entrar", cambia(MAIN, "setAppearanceLightStatusBars(tema.claro)", "setAppearanceLightStatusBars(false)"), /no cambia los iconos/],
  ["la WebView vuelve a nacer verde", cambia(MAIN, "getBridge().getWebView().setBackgroundColor(color)", "getBridge().getWebView()"), /deja la WebView/],
  ["no se lee el tema guardado", cambia(MAIN, '.getString("tema", null)', '.getString("otro", null)'), /no abre con el tema guardado/],
  ["no se le dice a Android", cambia(MAIN, "super.onPostCreate(savedInstanceState);\n        avisaArranque();", "super.onPostCreate(savedInstanceState);"), /en onPostCreate/],
  ["se le dice cuando aún no escucha", cambia(MAIN, 'getString("tema", null));\n        pintaTema();', 'getString("tema", null));\n        pintaTema();\n        avisaArranque();'), /en onPostCreate/],
  ["el tema no se guarda", cambia(MAIN, '.putString("tema", tema.id).apply()', ".apply()"), /no guarda el tema/],
  ["el método no se expone", cambia(PLUGIN, "@PluginMethod\n    public void setTheme(", "public void setTheme("), /el plugin no le pasa/],
  ["la web no lo dice", cambia(I18N, "if(nat && nat.setTheme) nat.setTheme(", "if(false) nat.setTheme("), /la web le dice/],
  ["la web lo dice antes de pintar", cambia(I18N, 'document.documentElement.setAttribute("data-theme", t||"green");', 'natPlugin().setTheme({theme:t||"green"}); document.documentElement.setAttribute("data-theme", t||"green");'), /no se aplica entero/],
  ["el móvil vuelve a girar", cambia(MANIFIESTO, 'android:screenOrientation="portrait"', ""), /puede abrir tumbado/],
  ["la tableta también se queda de pie", cambia(MAIN, "ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED", "ActivityInfo.SCREEN_ORIENTATION_PORTRAIT"), /no suelta la tableta/],
  ["un plegable abierto sigue de pie", cambia(MAIN, "super.onConfigurationChanged(nueva);\n        ponOrientacion();", "super.onConfigurationChanged(nueva);"), /al abrir y al desplegar/],
  ["desplegarlo vuelve a abrir la app", cambia(MANIFIESTO, "smallestScreenSize|", ""), /girar o desplegar/],
  ["el fallo de la APK se escapa", cambia(I18N, 'nat.setTheme({theme:t||"green"}).catch(function(){});', 'nat.setTheme({theme:t||"green"});'), /llega a la web como error/],
]) {
  assert.ok((await revisa(lee)).some((x) => re.test(x)), `el mutante «${nombre}» pasa sin que nadie lo vea`);
  console.log(`  \u2713 mutante cazado: ${nombre}`);
}
console.log("arranque-android: OK");
