#!/usr/bin/env node
/**
 * LOS PASOS DE CAIXABANK (26/12/2026): a quién le salen y qué dicen. Lo que se toca va en e2e/banco-pasos.spec.mjs.
 *  · solo ese banco y solo con un navegador de móvil; imagin no (no deja entrar por la web, va por su app);
 *  · si la pieza no carga, el banco se abre igual;
 *  · primero el ordenador, luego el móvil con LAS DOS cosas y en su orden, y al final cómo dejarlo como estaba;
 *  · nadie abre el permiso de un banco sin pasar por la puerta.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createLogicSandbox, extractPureLogicSource } from "../scripts/load-pure-logic.mjs";

const lee = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const cli = createLogicSandbox();
vm.runInNewContext(extractPureLogicSource(lee("public/index.html")), cli, { filename: "pure-logic" });
vm.runInContext("globalThis.__LANG=LANG;globalThis.__idioma=function(l){CURLANG=l;};", cli);
for (const l of ["en", "ca"]) Object.assign(cli.__LANG[l] = cli.__LANG[l] || {}, JSON.parse(lee("public/i18n/" + l + ".json")));
Object.assign(cli.__LANG.es, JSON.parse(lee("public/i18n/es.json")));

const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const ORDENADOR = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
// La pieza, con un React de mentira que solo guarda el árbol.
cli.React = { Fragment: "f", createElement: (t, p, ...h) => typeof t === "function" ? t(p || {}) : { t, p: p || {}, h: h.flat(9).filter((x) => x != null && x !== false) } };
vm.runInContext(lee("src/lazy/banco-pasos.js"), cli, { filename: "banco-pasos" });
// Lo que pasa al tocar, puerta y pieza seguidas: "directo" (abre el banco) o "hoja" (enseña los pasos).
const toca = async (banco, ua, { carga = true, dice = false, suya = true } = {}) => {
  const pasos = [], yo = { fin() {}, suya: () => suya };
  cli.navigator = { userAgent: ua };
  cli.askConfirm = async () => { pasos.push("hoja"); return dice; };
  cli.trozoToque = (src, nombre, abre, falla) => { assert.equal(src + " " + nombre, "banco-pasos.js bancoPasos"); (carga ? abre : falla)(yo); };
  cli.bancoConPasos(banco, () => pasos.push("directo"));
  await new Promise((r) => setTimeout(r));
  return pasos.join();
};
for (const ua of [ANDROID, IPHONE]) {
  assert.equal(await toca("CaixaBank", ua), "hoja", "«Ahora no» no abre nada");
  assert.equal(await toca("CaixaBank", ua, { dice: true }), "hoja,directo");
  assert.equal(await toca("CaixaBank", ua, { dice: true, suya: false }), "hoja", "con otra cartera abierta ya no sigue");
  assert.equal(await toca("CaixaBank", ua, { carga: false }), "directo", "sin la pieza se abre el banco como siempre");
}
assert.equal(await toca("CaixaBank", ORDENADOR), "directo");
for (const b of ["imagin", "Imagin", "Banco de Sabadell", "BBVA", "ING", "Revolut", "Trade Republic", "Caixa Popular", "Caja Rural", "", null]) assert.equal(await toca(b, ANDROID), "directo", "no con " + b);

const busca = (n, f, out = []) => { if (n && n.t) { if (f(n)) out.push(n); n.h.forEach((x) => busca(x, f, out)); } return out; };
const texto = (n) => n && n.t === "style" ? "" : n && n.t ? n.h.map(texto).join(" ") : String(n ?? "");
const caminos = (o) => busca(o.sub, (n) => n.p["data-camino"]).map((n) => n.p["data-camino"]).join();
// Los rótulos, tal como salen en el teléfono y en el menú de cada idioma: es lo que se busca. Fuente: Android y Chrome.
const ROTULOS = {
  es: ["Abrir de forma predeterminada", "En el navegador", "Sitio para ordenador", "En la aplicación"],
  en: ["Open by default", "In your browser", "Desktop site", "In the app"],
  ca: ["Obre de manera predeterminada", "Al navegador", "Lloc web per a ordinador", "A l’aplicació"],
};
for (const lang of ["es", "en", "ca"]) {
  cli.__idioma(lang);
  for (const ios of [false, true]) {
    const o = cli.bancoPasosHoja(ios), todo = [o.title, o.ok, o.cancel, texto(o.sub)].join(" ");
    assert.ok(!/\{|bkp_|undefined/.test(todo), lang + ": sin huecos ni claves a la vista: " + todo);
    assert.ok(!/chrome|brave|safari|firefox|edge|samsung/i.test(todo), "no nombra ningún navegador");
    assert.ok(o.title && o.ok && o.cancel);
    assert.equal(caminos(o), ios ? "pc,iphone" : "pc,movil,fin");
    if (ios) continue;
    const li = busca(o.sub, (n) => n.t === "li").map(texto), fin = texto(busca(o.sub, (n) => n.p["data-camino"] === "fin")[0]);
    const [ajuste, nav, orden, enApp] = ROTULOS[lang];
    assert.equal(li.length, 4);
    assert.ok(li[0].includes(ajuste) && li[0].includes(nav), lang + ": el ajuste del teléfono");
    // Medido: el modo ordenador se guarda por sitio y solo sirve puesto en la web del banco y ANTES de abrirlo.
    assert.ok(li[1].includes("caixabank.es") && li[1].includes(orden), lang + ": el modo ordenador, en la web del banco");
    assert.ok(li[2].includes(o.ok), lang + ": y después, el botón de la hoja, con su mismo nombre");
    assert.ok(fin.includes(enApp) && fin.includes(orden), lang + ": al final se deshacen las dos cosas");
  }
}
cli.__idioma("es");
assert.match(texto(cli.bancoPasosHoja(true).sub), /Aún no lo hemos comprobado/);
// Lo que falla es volver con el enlace de la app: se dice en los tres idiomas (visto en un Android, 26/12).
for (const [l, r] of [["es", /No uses el enlace de la app/], ["en", /Don’t use the app’s link/], ["ca", /No facis servir l’enllaç de l’app/]]) {
  cli.__idioma(l); assert.match(texto(cli.bancoPasosHoja(false).sub), r);
}

// Los sitios que abren un banco pasan por la puerta: tantas puertas como permisos pedidos.
for (const [f, veces] of [["10-app-components", 1], ["11-app-main", 1]]) {
  const m = lee("src/modules/" + f + ".js");
  assert.equal(m.split("bancoConPasos(").length - 1, veces, f);
  assert.equal(m.split("bankConnectOnce(").length - 1, veces, f);
  assert.ok(m.indexOf("bancoConPasos(") < m.indexOf("bankConnectOnce("), f);
}
console.log("banco-pasos: OK");
