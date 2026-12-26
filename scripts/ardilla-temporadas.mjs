/**
 * ardilla-temporadas.mjs — lo que lleva puesto la ardilla en cada temporada: de su dibujo a `public/ardilla-<temporada>.webp`.
 *
 * Los dibujos son los aprobados el 22/12/2026, uno por temporada, hechos sobre la figura de 100x100. Los ocho salen a la escala
 * de `ardilla-cuerpo.webp` y en el mismo marco, el de `.ard-comp` (src/shell.html): la caja del cuerpo y un trozo más por
 * arriba, para los gorros. Tiene que compartir con ella los lados y los pies, porque el navegador redondea cada caja a píxeles
 * enteros: con un marco más ajustado, en su botón se separaban un píxel y se veía el fondo entre el huevo y ella.
 *
 * En la app va TODO en una capa por encima de ella. Lo que en el dibujo va detrás (`<g id="detras">`) se recorta aquí con la
 * silueta del cuerpo, y con la silueta encogida: con la justa, los dos bordes suavizados dejan ver el fondo y queda una línea.
 *
 * Uso: `node scripts/ardilla-temporadas.mjs [temporada…]`. Necesita el Chromium de Playwright. Si un dibujo se sale del marco, aborta.
 */
import fs from "node:fs";
import { chromium } from "@playwright/test";
import { conFreno } from "./freno-red.mjs";

const DIBUJOS = "scripts/recursos/ardilla-temporadas", ESCALA = 3.48; // píxeles por unidad del dibujo: el cuerpo mide 348
const MARCO = { x: 0, y: -48, ancho: 348, alto: 396 };                // en esos píxeles, desde la esquina de la figura
const AIRE = 60, ENCOGE = 1.5;                                        // el aire es para ver si algo se sale
const PESO = 5000, CALIDADES = [.86, .82, .78, .74];                  // la mejor que quepa en ese peso; con menos se borra el punto de las bufandas

async function pinta({ svg, cuerpo, m, escala, aire, encoge, calidades }) {
  const ancho = m.ancho + 2 * aire, alto = m.alto + 2 * aire, x = m.x - aire, y = m.y - aire;
  const lienzo = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d", { willReadFrequently: true });
  const carga = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
  const raiz = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
  const parte = async (id, otra) => {
    const s = raiz.cloneNode(true);
    if (!s.querySelector("#" + id)) return null;
    s.querySelector("#" + otra)?.remove();
    s.setAttribute("viewBox", [x, y, ancho, alto].map((v) => v / escala).join(" "));
    s.setAttribute("width", ancho); s.setAttribute("height", alto);
    return carga("data:image/svg+xml," + encodeURIComponent(new XMLSerializer().serializeToString(s)));
  };
  const c = lienzo(ancho, alto), detras = await parte("detras", "delante"), delante = await parte("delante", "detras");
  if (detras) {
    c.drawImage(detras, 0, 0);
    const s = lienzo(ancho, alto), r = Math.ceil(encoge);
    s.drawImage(await carga(cuerpo), -x, -y);
    const de = s.getImageData(0, 0, ancho, alto), a = s.createImageData(ancho, alto);
    for (let v = r; v < alto - r; v++) for (let u = r; u < ancho - r; u++) {
      let min = 255;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= encoge * encoge) min = Math.min(min, de.data[((v + j) * ancho + u + i) * 4 + 3]);
      a.data[(v * ancho + u) * 4 + 3] = min;
    }
    s.putImageData(a, 0, 0);
    c.globalCompositeOperation = "destination-out"; c.drawImage(s.canvas, 0, 0);
    c.globalCompositeOperation = "source-over";
  }
  if (delante) c.drawImage(delante, 0, 0);
  const d = c.getImageData(0, 0, ancho, alto).data, caja = [ancho, alto, 0, 0];
  for (let v = 0; v < alto; v++) for (let u = 0; u < ancho; u++) if (d[(v * ancho + u) * 4 + 3] > 5) {
    caja[0] = Math.min(caja[0], u); caja[1] = Math.min(caja[1], v); caja[2] = Math.max(caja[2], u + 1); caja[3] = Math.max(caja[3], v + 1);
  }
  const f = lienzo(m.ancho, m.alto);
  f.drawImage(c.canvas, -aire, -aire);
  // La transparencia va sin pérdidas y pesa más que el color: con 64 niveles en vez de 256 baja una quinta parte y se ve igual.
  const p = f.getImageData(0, 0, m.ancho, m.alto);
  for (let i = 3; i < p.data.length; i += 4) p.data[i] = Math.round(Math.round(p.data[i] / 255 * 63) / 63 * 255);
  f.putImageData(p, 0, 0);
  return { webps: calidades.map((q) => f.canvas.toDataURL("image/webp", q)), sobra: [caja[0] - aire, caja[1] - aire, ancho - aire - caja[2], alto - aire - caja[3]] };
}

/** Chromium mete en cada .webp un perfil de color de 456 bytes, y es el que se da por hecho cuando no hay ninguno. */
function sinPerfil(b) {
  const trozos = [];
  for (let o = 12, fin; o < b.length; o = fin) {
    const n = b.readUInt32LE(o + 4);
    fin = o + 8 + n + n % 2;
    if (b.toString("latin1", o, o + 4) !== "ICCP") trozos.push(b.subarray(o, fin));
  }
  const r = Buffer.concat([b.subarray(0, 12), ...trozos]);
  r.writeUInt32LE(r.length - 8, 4);
  r[20] &= ~0x20; // la marca de «lleva perfil», en el primer trozo
  return r;
}

const todas = fs.readdirSync(DIBUJOS).map((f) => f.replace(".svg", "")), cuales = process.argv.length > 2 ? process.argv.slice(2) : todas;
const nav = await chromium.launch(await conFreno()), page = await nav.newPage();
let total = 0;
try {
  for (const t of cuales) {
    const { webps, sobra } = await page.evaluate(pinta, { svg: fs.readFileSync(`${DIBUJOS}/${t}.svg`, "utf8"), m: MARCO, escala: ESCALA, aire: AIRE, encoge: ENCOGE, calidades: CALIDADES,
      cuerpo: `data:image/webp;base64,${fs.readFileSync("public/ardilla-cuerpo.webp", "base64")}` });
    if (Math.min(...sobra) < 0) throw new Error(`${t} se sale del marco (izquierda, arriba, derecha, abajo): ${sobra}`);
    const salen = webps.map((w) => sinPerfil(Buffer.from(w.split(",")[1], "base64"))), b = salen.find((x) => x.length <= PESO) || salen.at(-1);
    fs.writeFileSync(`public/ardilla-${t}.webp`, b);
    total += b.length;
    console.log(`${t}: ${b.length} B, calidad ${CALIDADES[salen.indexOf(b)]}; le sobra al marco ${sobra.join(", ")} px`);
  }
} finally { await nav.close(); }
console.log(`${cuales.length} ficheros, ${total} B`);
