/* Tabla mínima de commits viejo → nuevo de la reescritura de historial del 2026-11-30.
   Ese día se pasó filter-repo para quitar cifras reales de docs/memoria (el repo es público).
   Reescribir el historial cambia el hash de todos los commits, pero el CONTENIDO de los commits
   antiguos se queda como estaba: si un fichero citaba un commit, lo sigue citando con el hash
   de antes, que ya no existe. Lo vivo y los literales de los tests se tradujeron al hash nuevo;
   al leer una fuente histórica con `git show` sale el viejo y no casa con nada.

   Solo están los pares que de verdad aparecen en esas lecturas (y el del panel de beta en
   10-app-components.js, que docs-frescura tiene que reconocer). Su único uso es traducir lo que
   se lee de commits antiguos y esa excepción de docs-frescura; lo vivo nunca pasa por aquí. */
export const SHAS_REESCRITOS = Object.freeze({
  "26972970d216f272b0d555d7d8548bb99afd6ba5": "ac1176f340c1d68cc20dab11b9ed9f162d3d20c5",
  "17aeacc03f595412c044d276c900707cbbd008c8": "03569d63056abf0e8c7cfb471b6ce7e7b43aa182",
  "f4ffb9340adfd0a13b631271e8158d2c630613c0": "68fb379aa0c810dc1c26630265ec02f589d9963a",
  "b2e5e052255fedf73356cba1666ea7f920bbfa1f": "7523f83f53e0c3639df685bdbca51aa0a0dd415b"
});

// Un hash corto (7+) del viejo se traduce al corto del nuevo con la misma longitud: así lo
// habría escrito quien lo citó, y una secuencia que no sea prefijo de la tabla no se toca.
const HEX = /(?<![0-9a-f])[0-9a-f]{7,40}(?![0-9a-f])/g;
export function nuevoDeViejo(hex) {
  for (const [viejo, nuevo] of Object.entries(SHAS_REESCRITOS))
    if (viejo.startsWith(hex)) return nuevo.slice(0, hex.length);
  return null;
}
export function conShasReescritos(texto) {
  return String(texto).replace(HEX, hex => nuevoDeViejo(hex) || hex);
}
// Para docs-frescura: dos líneas son «solo SHA» si fuera de las secuencias hex son idénticas y
// cada hex que cambia es un par de la tabla. Cualquier otro carácter distinto la descalifica.
export function soloShasReescritos(antes, despues) {
  const a = String(antes).split(HEX), b = String(despues).split(HEX);
  const ha = String(antes).match(HEX) || [], hb = String(despues).match(HEX) || [];
  if (a.length !== b.length || ha.length !== hb.length || a.some((trozo, i) => trozo !== b[i])) return false;
  return ha.every((hex, i) => hex === hb[i] || nuevoDeViejo(hex) === hb[i]);
}
// Un fichero entero: mismas líneas y cada una igual o «solo SHA». Si falta una de las dos
// versiones (alta o baja del fichero) no es una traducción y cuenta como código.
export function ficheroSoloShas(antes, despues) {
  if (antes == null || despues == null) return false;
  const a = String(antes).split("\n"), b = String(despues).split("\n");
  return a.length === b.length && a.every((linea, i) => linea === b[i] || soloShasReescritos(linea, b[i]));
}
