#!/usr/bin/env node
/**
 * EL ICONO ES LA ARDILLA EN TODAS PARTES, Y CADA FICHERO MIDE LO QUE DICE.
 *
 * El icono está repartido en 36 PNG (web, lanzador de Android por densidad y avisos), y un fallo en uno
 * solo se ve en el móvil de otro: el nuestro coge xxxhdpi y nunca enseñaría el de hdpi. Por eso se miran
 * todos: medida real (la del PNG, no la del nombre), que sea el mismo dibujo y que no quede ninguno de
 * los de antes.
 *
 * Si alguien vuelve a generar los logos anteriores, o vuelven en una mezcla, esto se pone rojo. Los
 * mutantes del final comprueban que de verdad se pone. El arranque de
 * Android es liso, de un solo color hasta que pinta la web. El dibujo de la carga lo mira `aely-logo-unico`.
 * De la ardilla que se mueve se miran sus ficheros: las capas del salto y el complemento de cada temporada.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const RES = "android/app/src/main/res/", MIP = RES + "mipmap-";
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
/* Huella (sha256 recortado) de los iconos anteriores: la cartera de la web y la A de Android. */
const VIEJOS = new Set(["84d852724496", "246031bb101a", "0ddf96b8a06f", "b3f2af43eb11", "7e4d520dc567", "1e82e0577378",
  "c544416e8646", "3ba7d8814611", "491b8e68697e", "9372d6428ac3", "c17e30af4a19", "f0e39bf41720", "45b13a6aa671"]);
const huella = (b) => createHash("sha256").update(b).digest("hex").slice(0, 12);

const leidos = new Map(), abiertos = new WeakMap();
const disco = (f) => {
  if (!leidos.has(f)) leidos.set(f, existsSync(join(raiz, f)) ? readFileSync(join(raiz, f)) : null);
  return leidos.get(f);
};
const abre = (b) => { if (!abiertos.has(b)) abiertos.set(b, PNG.sync.read(b)); return abiertos.get(b); };
const enCarpeta = (d) => readdirSync(join(raiz, d)).filter((f) => f.endsWith(".png")).map((f) => d + "/" + f);
const todos = [...enCarpeta("public"), ...readdirSync(join(raiz, RES)).filter((d) => /^(mipmap|drawable)/.test(d)).flatMap((d) => enCarpeta(RES + d))];

const luz = (p, i) => p.data[i] * p.data[i + 3] / 65025;
/* El dibujo en 8x8 casillas: basta para distinguir la ardilla de otro logo y no depende del tamaño. */
function rejilla(p) {
  const s = new Array(64).fill(0), n = new Array(64).fill(0);
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) {
    const c = Math.floor(y * 8 / p.height) * 8 + Math.floor(x * 8 / p.width);
    s[c] += luz(p, (y * p.width + x) * 4); n[c]++;
  }
  return s.map((v, k) => v / n[k]);
}
function diferencia(a, b) { const x = rejilla(a), y = rejilla(b); return x.reduce((m, v, k) => m + Math.abs(v - y[k]), 0) / 64; }
/* Hasta dónde llega el dibujo desde el centro, en partes del lado. */
function radio(p) {
  let m = 0;
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++)
    if (luz(p, (y * p.width + x) * 4) > 0.5) m = Math.max(m, Math.hypot(x + 0.5 - p.width / 2, y + 0.5 - p.height / 2));
  return m / p.width;
}
const opaco = (p) => { for (let i = 3; i < p.data.length; i += 4) if (p.data[i] !== 255) return false; return true; };

let peor = 0;
function revisa(lee, viejos = VIEJOS) {
  const fallos = [], exige = (ok, txt) => { if (!ok) fallos.push(txt); };
  const png = (f, lado) => {
    const b = lee(f);
    if (!b) { fallos.push("falta " + f); return null; }
    const p = abre(b);
    exige(p.width === lado && p.height === lado, `${f} mide ${p.width}x${p.height} y tiene que medir ${lado}x${lado}`);
    return p;
  };
  const mismo = (f, p, ref) => {
    if (!p || !ref) return;
    const d = diferencia(p, ref); if (lee === disco) peor = Math.max(peor, d);
    exige(d < 0.08, `${f} no es la misma ardilla (se aparta ${d.toFixed(3)})`);
  };

  // Web: a sangre y sin transparencia; el recortable lleva aire porque Android lo corta en círculo (80 %).
  const web = png("public/icon-512.png", 512), recortable = png("public/icon-512-maskable.png", 512);
  for (const [f, l] of [["icon-16", 16], ["icon-32", 32], ["apple-touch-icon", 180], ["icon-192", 192], ["icon-512", 512]]) {
    const p = png(`public/${f}.png`, l); mismo(`public/${f}.png`, p, web);
    exige(p && opaco(p), `public/${f}.png tiene transparencia: en el iPhone sale con fondo negro del sistema`);
  }
  exige(recortable && opaco(recortable) && radio(recortable) <= 0.4 + 0.5 / 512, "icon-512-maskable.png se corta con la máscara redonda");
  const man = JSON.parse(String(lee("public/manifest.json"))), uso = { "icon-192.png": "any", "icon-512.png": "any", "icon-512-maskable.png": "maskable" };
  exige(man.icons.length === 3 && man.icons.every((i) => uso[i.src] === i.purpose), "manifest.json: 192 y 512 son «any» y solo el maskable es «maskable» (juntos, el dibujo se corta)");
  for (const i of man.icons) { const b = lee("public/" + i.src); exige(b && i.sizes === abre(b).width + "x" + abre(b).height, `manifest.json: ${i.src} no mide ${i.sizes}`); }
  const shell = String(lee("src/shell.html")), sw = String(lee("public/sw.js"));
  for (const l of [16, 32]) exige(shell.includes(`<link rel=icon sizes=${l}x${l} href=icon-${l}.png>`), `shell.html no enlaza el icono de pestaña de ${l} px`);
  for (const f of ["icon-16", "icon-32", "icon-192", "icon-512", "apple-touch-icon"]) exige(sw.includes(`"./${f}.png"`), `sw.js no guarda ${f}.png para abrir sin conexión`);

  // Las dos capas de la ardilla que salta en la carga: sin una de ellas, o sin red y sin copia, sale la plana.
  for (const f of ["ardilla-cuerpo", "ardilla-cola"]) {
    exige(shell.includes(`src="${f}.webp"`), `shell.html no pide ${f}.webp con ruta relativa: la beta vive en una subcarpeta`);
    // La oscura, para el tema claro: la pide el guion del salto componiendo su nombre, y si falta sale la plana.
    for (const n of [f, f + "-oscura"]) {
      const b = lee(`public/${n}.webp`);
      exige(b, `falta public/${n}.webp`);
      exige(!b || b.length <= 8192, `public/${n}.webp pesa ${b && b.length} bytes y el tope son 8192`);
      exige(sw.includes(`"./${n}.webp"`), `sw.js no guarda ${n}.webp para abrir sin conexión`);
    }
  }

  // Lo que lleva puesto cada temporada. La lista es la de Ajustes: una temporada nueva sin su dibujo es ella sin nada.
  const temporadas = [...((String(lee("src/modules/01-i18n.js")).match(/const SEASONS=\[(.*?)\];/) || [])[1] || "").matchAll(/\["([a-z]+)"/g)].map((m) => m[1]).filter((t) => t !== "none");
  exige(temporadas.length, "no encuentro la lista de temporadas (SEASONS)");
  // Su caja en pantalla es el marco con que se dibujó, hasta la milésima: si no casan, el gorro no cae en la cabeza.
  const [, sube, ancho, alto] = (String(lee("scripts/ardilla-temporadas.mjs")).match(/MARCO = \{ x: 0, y: (-\d+), ancho: (\d+), alto: (\d+) \}/) || []).map(Number);
  const caja = Number((shell.match(/\.ard-comp\{[^}]*inset:(-[\d.]+)% 0 0;/) || [])[1]);
  exige(alto === ancho - sube && Math.abs(caja - sube * 100 / ancho) < 0.001, `shell.html: la caja del complemento sube un ${caja} % y su marco pide un ${(sube * 100 / ancho).toFixed(3)} %`);
  let pesan = 0;
  for (const t of temporadas) {
    const f = `ardilla-${t}.webp`, b = lee("public/" + f), mide = b && b.length > 30 && `${b.readUIntLE(24, 3) + 1}x${b.readUIntLE(27, 3) + 1}`;
    pesan += b ? b.length : 0;
    exige(b, `falta public/${f}`);
    exige(!b || mide === `${ancho}x${alto}`, `public/${f} mide ${mide} y su marco ${ancho}x${alto}`);
    exige(!b || b.length <= 7168, `public/${f} pesa ${b && b.length} bytes y el tope son 7168`);
    exige(shell.includes(`html[data-season="${t}"] .ard-comp{background-image:url(${f});}`), `shell.html no pide ${f} con ruta relativa: la beta vive en una subcarpeta`);
    exige(sw.includes(`"./${f}"`), `sw.js no guarda ${f} para abrir sin conexión`);
  }
  // Se guardan todos en cada móvil, se use la temporada que se use: por eso hay también un tope a la suma.
  exige(pesan <= 40000, `los complementos pesan ${pesan} bytes entre todos y el tope son 40000`);

  // Android: las tres capas, los dos clásicos (Android 7) y el de los avisos, en las cinco densidades.
  const mono = png(MIP + "xxxhdpi/ic_launcher_monochrome.png", 432), aviso = png(RES + "drawable-xxxhdpi/ic_stat_micartera.png", 96);
  for (const [d, k] of Object.entries(DENS)) {
    for (const capa of ["foreground", "monochrome"]) {
      const f = `${MIP}${d}/ic_launcher_${capa}.png`, p = png(f, 108 * k); mismo(f, p, mono);
      // 66 de los 108 dp: lo único que se ve con cualquier máscara (11/9: «sale cortado los bordes»).
      exige(p && radio(p) <= 33 / 108 + 0.5 / p.width, `${f} se sale de la zona segura`);
    }
    const fondo = png(`${MIP}${d}/ic_launcher_background.png`, 108 * k);
    exige(fondo && opaco(fondo), `el fondo de ${d} tiene transparencia`);
    for (const [n, ref] of [["ic_launcher", web], ["ic_launcher_round", recortable]]) { const f = `${MIP}${d}/${n}.png`; mismo(f, png(f, 48 * k), ref); }
    const f = `${RES}drawable-${d}/ic_stat_micartera.png`; mismo(f, png(f, 24 * k), aviso);
  }
  for (const x of ["ic_launcher.xml", "ic_launcher_round.xml"]) {
    const xml = String(lee(MIP + "anydpi-v26/" + x)).replace(/<!--[\s\S]*?-->/g, "");
    for (const capa of ["background", "foreground", "monochrome"])
      exige(xml.includes(`<${capa} android:drawable="@mipmap/ic_launcher_${capa}"/>`), `${x} sin su <${capa}>`);
  }

  for (const f of todos) {
    const b = lee(f); exige(!b || !viejos.has(huella(b)), `${f} sigue siendo el icono de antes`);
  }
  // Con uno solo de estos, ese móvil (o ese giro de pantalla) arranca con la cartera y no con splash.xml.
  for (const d of ["", ...["land", "port"].flatMap((o) => Object.keys(DENS).map((n) => `-${o}-${n}`))])
    exige(!lee(`${RES}drawable${d}/splash.png`), `queda la cartera del arranque en drawable${d}/splash.png`);
  // Un solo color desde que se toca el icono hasta que pinta la web: sin icono transparente Android 12+ pone el del
  // lanzador, y sin fondo propio la WebView se ve en blanco (capturas de la CI del 22/12, de 5,58 a 6,77 s).
  const liso = (f) => String(lee(f)).replace(/<!--[\s\S]*?-->/g, ""), tema = liso(RES + "values/styles.xml");
  const color = (liso(RES + "values/colors.xml").match(/name="colorPrimary">([^<]*)</) || [])[1];
  exige(color === "#0B140F", `colors.xml: el arranque es ${color} y la carga web #0B140F`);
  exige(tema.includes('"windowSplashScreenBackground">@color/colorPrimary<') && tema.includes('"windowSplashScreenAnimatedIcon">@android:color/transparent<'), "styles.xml: el arranque de Android 12+ no es liso");
  exige(/<layer-list[^>]*>\s*<item android:drawable="@color\/colorPrimary" \/>\s*<\/layer-list>/.test(liso(RES + "drawable/splash.xml")), "splash.xml: el arranque de Android anterior al 12 no es liso");
  exige((JSON.parse(String(lee("capacitor.config.json"))).android || {}).backgroundColor === color, "capacitor.config.json: la WebView no nace del color del arranque");
  exige(!lee(RES + "drawable/ic_stat_micartera.xml"), "queda el billetero de los avisos en drawable/ic_stat_micartera.xml");
  return fallos;
}

console.log("icono-fuvy");
assert.deepEqual(revisa(disco), []);
console.log(`  \u2713 ${todos.length} PNG revisados; el que más se aparta del original, ${peor.toFixed(3)} de 0,08`);

const con = (f, b) => (g) => g === f ? b : disco(g);
const cuadro = (l) => { const p = new PNG({ width: l, height: l }); p.data.fill(255); return PNG.sync.write(p); };
const REDONDO = MIP + "anydpi-v26/ic_launcher_round.xml", MAN = "public/manifest.json", FG = MIP + "hdpi/ic_launcher_foreground.png";
const cambia = (f, de, a) => { const s = String(disco(f)); assert.equal(s.split(de).length, 2, "mutante sobre fuente real: " + de); return con(f, s.replace(de, a)); };
const ICONO_12 = '"windowSplashScreenAnimatedIcon">';
for (const [nombre, lee, re, viejos] of [
  ["una densidad con otro dibujo", con(FG, cuadro(162)), /hdpi\/ic_launcher_foreground\.png no es la misma/],
  ["una densidad se queda con el icono de antes", disco, /hdpi\/ic_launcher_foreground\.png sigue siendo/, new Set([huella(disco(FG))])],
  ["Android 12+ vuelve a poner icono", cambia(RES + "values/styles.xml", ICONO_12 + "@android:color/transparent", ICONO_12 + "@mipmap/ic_launcher_foreground"), /^styles\.xml/],
  ["Android antiguo vuelve a llevar dibujo", cambia(RES + "drawable/splash.xml", "</layer-list>", '<item><bitmap android:src="@mipmap/ic_launcher" /></item></layer-list>'), /^splash\.xml/],
  ["el arranque de otro color", cambia(RES + "values/colors.xml", '"colorPrimary">#0B140F', '"colorPrimary">#0A1310'), /^colors\.xml/],
  ["la WebView vuelve a nacer blanca", cambia("capacitor.config.json", '"android": {', '"otra": {'), /^capacitor\.config/],
  ["vuelve la cartera del arranque", con(RES + "drawable-port-xxhdpi/splash.png", cuadro(9)), /drawable-port-xxhdpi\/splash\.png/],
  ["otro dibujo en el clásico", con(MIP + "xhdpi/ic_launcher.png", cuadro(96)), /no es la misma ardilla/],
  ["medida cambiada", con(MIP + "mdpi/ic_launcher_round.png", disco(MIP + "hdpi/ic_launcher_round.png")), /mide 72x72/],
  ["el 192 vuelve a ser recortable", con(MAN, String(disco(MAN)).replace('"any"', '"any maskable"')), /manifest\.json/],
  ["el redondo pierde el monocromo", con(REDONDO, String(disco(REDONDO)).replace(/<monochrome[^>]*>/, "")), /ic_launcher_round\.xml/],
  ["falta una capa de la carga", con("public/ardilla-cola.webp", null), /falta public\/ardilla-cola/],
  ["una capa de la carga engorda", con("public/ardilla-cuerpo.webp", Buffer.alloc(8193)), /ardilla-cuerpo\.webp pesa 8193/],
  ["una capa se pide desde la raíz del dominio", cambia("src/shell.html", 'src="ardilla-cola.webp"', 'src="/ardilla-cola.webp"'), /shell\.html no pide ardilla-cola/],
  ["una capa no se guarda sin conexión", cambia("public/sw.js", '"./ardilla-cuerpo.webp", ', ""), /sw\.js no guarda ardilla-cuerpo\.webp/],
  ["falta una capa oscura", con("public/ardilla-cola-oscura.webp", null), /falta public\/ardilla-cola-oscura/],
  ["una capa oscura engorda", con("public/ardilla-cuerpo-oscura.webp", Buffer.alloc(8193)), /ardilla-cuerpo-oscura\.webp pesa 8193/],
  ["una capa oscura no se guarda sin conexión", cambia("public/sw.js", '"./ardilla-cola-oscura.webp", ', ""), /sw\.js no guarda ardilla-cola-oscura/],
  ["una temporada sin su dibujo", con("public/ardilla-pascua.webp", null), /falta public\/ardilla-pascua/],
  ["una temporada nueva sin dibujo", cambia("src/modules/01-i18n.js", '["primavera","🌸"]]', '["primavera","🌸"],["carnaval","🎭"]]'), /falta public\/ardilla-carnaval/],
  ["un complemento engorda", con("public/ardilla-otono.webp", Buffer.alloc(7169)), /ardilla-otono\.webp pesa 7169/],
  ["los complementos engordan entre todos", (g) => /ardilla-(otono|verano)\.webp/.test(g) ? Buffer.alloc(7168) : disco(g), /pesan \d+ bytes entre todos/],
  ["un complemento con otro recorte", con("public/ardilla-verano.webp", disco("public/ardilla-cuerpo.webp")), /ardilla-verano\.webp mide 348x348/],
  ["la caja del complemento se mueve", cambia("src/shell.html", "inset:-13.793% 0 0", "inset:-13.7% 0 0"), /la caja del complemento sube/],
  ["un complemento se pide desde la raíz del dominio", cambia("src/shell.html", "url(ardilla-mundial.webp)", "url(/ardilla-mundial.webp)"), /shell\.html no pide ardilla-mundial/],
  ["un complemento no se guarda sin conexión", cambia("public/sw.js", '"./ardilla-invierno.webp", ', ""), /sw\.js no guarda ardilla-invierno/],
]) {
  assert.ok(revisa(lee, viejos).some((x) => re.test(x)), `el mutante «${nombre}» pasa sin que nadie lo vea`);
  console.log(`  \u2713 mutante cazado: ${nombre}`);
}
console.log("icono-fuvy: OK");
