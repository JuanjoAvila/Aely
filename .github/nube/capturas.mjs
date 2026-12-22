// Mutantes de la temporada: se rompe UNA cosa en lo ya construido y la prueba que la vigila tiene que ponerse en rojo, y por lo suyo.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
const sal = process.argv[2], APP = "public/index.html", SW = "public/sw.js", SPEC = "e2e/ardilla-temporada.spec.mjs";
const CAJA = "html[data-season] .ard-comp{display:block;}", tras = (css) => [CAJA, CAJA + css];
const M = [
  ["fuera del salto", APP, '<i class="ard-ojo"></i><i class="ard-comp"></i></span></span></div>', '<i class="ard-ojo"></i></span><i class="ard-comp"></i></span></div>', "navidad: va pegado", /ms del salto, la peor franja/],
  ["3 px a un lado", APP, ".ard-comp{display:none;position:absolute;", ".ard-comp{display:none;translate:3px;position:absolute;", "navidad: lo lleva puesto", /al abrir, la peor franja/],
  ["1 px a un lado, solo en su botón", APP, ...tras(".ardilla .ard-comp{translate:1px;}"), "navidad: lo lleva puesto", /en su botón, la peor franja/],
  ["la vuelta de 100 ms no lo espera", APP, "&&(!extra||extra.complete||vez>3)", "", "si el dibujo tarda", /a los 399 ms lo espera/],
  ["al descodificar no lo espera", APP, ".concat(extra?extra.decode().catch(function(){}):[])", "", "si el dibujo tarda", /a los 399 ms lo espera/],
  ["si falta, sale la plana", APP, "extra.decode().catch(function(){})", "extra.decode()", "si el dibujo no está", /mcl-trazo/],
  ["cambia por el aire", APP, 'comp.style.cssText=extra&&extra.complete&&extra.naturalWidth?"display:block;background-image:url("+puesto[1]+")":"display:none";', "", "si la nube trae otra", /carga halloween/],
  ["le aparece por el camino", APP, 'comp.style.cssText=extra&&extra.complete&&extra.naturalWidth?"display:block;background-image:url("+puesto[1]+")":"display:none";', "", "si el dibujo tarda", /carga navidad/],
  ["teñido en claro", APP, ...tras('html[data-theme="light"] .ard-comp{filter:brightness(.6);}'), "navidad en claro", /la peor franja/],
  ["sin data-season en la carga", APP, 'if(_se&&_se!=="none")document.documentElement.setAttribute("data-season",_se);', "", "ponerla ya en la carga", /"temporada": undefined/],
  ["«none» como si fuera una temporada", APP, 'if(_se&&_se!=="none")document', "if(_se)document", "con «Ninguna»", /"none"/],
  ["algo se mueve detrás", APP, ...tras("html[data-season] body{animation:mut 1s infinite;}@keyframes mut{to{opacity:.99}}"), "ponerla ya en la carga", /"detras": [1-9]/],
  ["el botón sin su pieza", APP, 'React.createElement("i",{className:"ard-ojo"}), React.createElement("i",{className:"ard-comp"})', 'React.createElement("i",{className:"ard-ojo"})', "navidad: lo lleva puesto", /en su botón, lo que lleva/],
  ["el botón le corta la punta", APP, ...tras(".ardilla .ard{clip-path:inset(0);}"), "halloween: lo lleva puesto", /en su botón, la peor franja/],
  ["dibujo sin temporada", APP, "inset:-13.793% 0 0;background:0 0/100% 100% no-repeat;}", "inset:-13.793% 0 0;background:url(ardilla-navidad.webp) 0 0/100% 100% no-repeat;display:block;}", "con «Ninguna»", /dibujos pedidos/],
  ["dibujo en la bienvenida", APP, 'puesto=raiz.hasAttribute("data-season")&&/url', 'puesto=[0,"ardilla-navidad.webp"]||/url', "en la bienvenida", /carga navidad|dibujos pedidos/],
  ["las pruebas no mandan", APP, "var _se=_s&&_s.settings&&_s.settings.season;", 'var _se=(JSON.parse(localStorage.getItem("micartera_v3")||"{}").settings||{}).season;', "en el modo pruebas", /al abrir, lo que lleva/],
  ["uno sin guardar", SW, '"./ardilla-mundial.webp", ', "", "sin conexión", /los ocho, guardados/],
  ["escondido con movimiento reducido", APP, ...tras("@media (prefers-reduced-motion:reduce){.ard-comp{visibility:hidden;}}"), "reducir movimiento", /al abrir, la peor franja/],
  ["en el iPhone sale sin él", APP, "if(bien&&!seVe&&!quieta()){ lista=true; return; }", "if(bien&&!seVe&&!quieta()){ lista=true; comp.remove(); return; }", "en la app de iPhone", /carga nada/],
  ["«Ninguna» no se lo quita", APP, CAJA, ".ard-comp{display:block;}", "cambiarla en Ajustes", /Expected(?: string)?:\s+"none"/],
  ["con candado queda suelto", APP, 'l.classList.remove("mcl-espera");\n    if(bien) salta();', 'l.classList.remove("mcl-espera"); document.body.appendChild(comp.cloneNode());\n    if(bien) salta();', "con candado", /toHaveCount/],
];
const corre = (g) => {
  const r = spawnSync("npx", ["playwright", "test", SPEC, "--project=chromium", "--workers=2", "--retries=0", ...(g ? ["-g", g] : [])],
    { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, MC_E2E_OUTPUT_DIR: "mut-res", MC_E2E_REPORT: "mut-res/pw.json" } });
  return { e: r.status, t: (r.stdout || "") + (r.stderr || "") };
};
const cuenta = (t) => (t.match(/^\s*\d+ (?:passed|failed|skipped|flaky|did not run).*$/gm) || []).map((x) => x.trim()).join(", ");
const filas = [], di = (x) => { filas.push(x); console.log(x); fs.writeFileSync(`${sal}/mutantes.txt`, filas.join("\n") + "\n"); };
let mal = 0;
// Primero que cada cambio encuentra su sitio, una sola vez: un mutante que no cambia nada pasaría por «vivo».
for (const [n, f, de] of M) if (fs.readFileSync(f, "utf8").split(de).length !== 2) { mal++; di(`NO ENCAJA «${n}»: ${fs.readFileSync(f, "utf8").split(de).length - 1} veces`); }
if (mal) process.exit(1);
const t0 = Date.now(), seg = () => Math.round((Date.now() - t0) / 1000) + " s";
for (const [n, f, de, a, g, por] of M) {
  if (Date.now() - t0 > 14 * 60_000) { mal++; di(`SIN CORRER por tiempo «${n}»`); continue; }
  const era = fs.readFileSync(f, "utf8");
  let r;
  try { fs.writeFileSync(f, era.replace(de, () => a)); r = corre(g); } finally { fs.writeFileSync(f, era); }
  const err = (r.t.match(/^\s+(?:Error:|Locator:|Expected|Received|[-+]\s+\S).*$/gm) || []).map((x) => x.trim().slice(0, 130));
  const suyo = por.test(err.join("\n")), bien = r.e === 1 && / 1 failed/.test(r.t) && suyo;
  if (!bien) mal++;
  di(`${bien ? "CAZADO" : r.e === 0 ? "VIVO" : "ROJO POR OTRA COSA"} «${n}» EXIT ${r.e} (${cuenta(r.t)}) ${seg()}`);
  if (err.length) di("    " + err.slice(0, 9).join(" | "));
  fs.writeFileSync(`${sal}/${n.replace(/[^\wáéíóúñ]+/g, "-")}.txt`, r.t);
}
// Y al final, todo devuelto a su sitio, la prueba entera: si algo quedara roto, los rojos de arriba no valdrían.
const fin = corre(); if (fin.e) mal++;
fs.writeFileSync(`${sal}/entera-al-final.txt`, fin.t);
di(`ENTERA, ya sin mutantes: EXIT ${fin.e} (${cuenta(fin.t)}) ${seg()}`);
di(`${M.length} mutantes, ${mal} mal`);
process.exit(mal ? 1 : 0);
