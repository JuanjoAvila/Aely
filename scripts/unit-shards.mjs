/* REPARTO DE LOS UNITARIOS EN TROZOS (1/12/2026, orden suya: CI de beta ≤20 min).
   En una sola máquina `--part unit` eran 27 min (run 46649310976: 1611 s, de ellos 137 de build).
   Cada trozo hace su propio build, así que no basta con repartir por número de tests: un reparto
   «uno de cada N» podía juntar listo-actor (291 s) y pull-historico-entero (209 s) en el mismo.
   Aquí se reparte por peso (LPT: el más pesado primero al trozo más vacío), con los tiempos
   medidos en ese run. Un test nuevo o que no esté en la tabla pesa PESO_DEFECTO: si con el tiempo
   uno crece mucho, el reparto sigue siendo correcto (todos corren), solo menos equilibrado; basta
   con añadirlo a PESOS con su tiempo de `test-results/runner-times.json`.
   Determinista: mismo orden de entrada y mismos pesos → mismo reparto en todas las máquinas, que es
   lo que garantiza que la unión de los N trozos es la suite entera y ningún test corre dos veces. */

export const UNIT_SHARDS = 3;
export const PESO_DEFECTO = 1;
/* «ingest-deno» es el bloque de tests Deno (supabase/), que va entero en un trozo. */
export const PESOS = {
  "listo-actor": 291,
  "pull-historico-entero": 209,
  "sync-memoria": 157,
  "i18n-bundle": 15, // eran 138: casi todo, el build sin cachés (12/12/2026)
  "ingest-deno": 120,
  "beta-veredictos": 102,
  // Medidos en el run 51588314163: con 90 y sin apuntar, un trozo de la vía rápida pasó de 330 s y se cortó.
  "auth-disposal-fit": 160,
  "limite-sugerido": 87,
  "pull-a-ratos": 31,
  "plan-traspaso-tabla": 15,
  "ci-reparto-e2e": 60,
  "inicio-v42": 54,
  "ob-iguales-ordinal": 26,
  "pure-logic-notes": 23,
  "patrimonio-serie-oraculo": 22,
  "fin36-debt-madrid-month": 20,
  "movilidad-categorias": 15,
  "novedades-idiomas": 14,
  "hist-book-reference": 14,
  "beta-tandas-vacias": 14,
  "auth-disposal": 13,
  "recibo-invariante": 12,
  "gemelos-incremental": 12,
  "backclose-history": 10,
  "fin04-plan-three-way": 9,
  "metas-pull-transport": 9,
};

/** @param {string} shard «i/N» @returns {{i:number,n:number}|null} (i empieza en 1) */
export function parseShard(shard) {
  const m = /^(\d+)\/(\d+)$/.exec(shard || "");
  if (!m) return null;
  const i = +m[1], n = +m[2];
  return i >= 1 && i <= n ? { i, n } : null;
}

/**
 * Reparte `names` en `n` trozos por peso. Devuelve un array de n listas, cada una en el orden
 * original de `names` (los tests se siguen ejecutando en el orden de siempre dentro del trozo).
 * @param {string[]} names
 * @param {number} n
 * @param {Record<string, number>} [pesos]
 * @param {number} [defecto] peso de lo que no está en la tabla (los e2e usan el suyo)
 * @returns {string[][]}
 */
export function repartoUnit(names, n, pesos = PESOS, defecto = PESO_DEFECTO) {
  if (!Number.isInteger(n) || n < 1) throw new Error("repartoUnit: n tiene que ser un entero ≥ 1");
  const dup = names.find((x, k) => names.indexOf(x) !== k);
  if (dup) throw new Error("repartoUnit: nombre repetido «" + dup + "»");
  const peso = (x) => (Object.hasOwn(pesos, x) ? pesos[x] : defecto);
  const orden = names.map((x, k) => [x, k]).sort((a, b) => peso(b[0]) - peso(a[0]) || a[1] - b[1]);
  const carga = Array(n).fill(0);
  const dueno = new Map();
  for (const [x] of orden) {
    let min = 0;
    for (let s = 1; s < n; s++) if (carga[s] < carga[min]) min = s;
    carga[min] += peso(x);
    dueno.set(x, min);
  }
  const out = Array.from({ length: n }, () => []);
  for (const x of names) out[dueno.get(x)].push(x);
  return out;
}

/** Los nombres que le tocan al trozo «i/N». Sin shard, todos. */
export function trozoUnit(names, shard, pesos = PESOS, defecto = PESO_DEFECTO) {
  if (!shard) return names.slice();
  const p = parseShard(shard);
  if (!p) throw new Error("shard inválido «" + shard + "» (va como i/N)");
  return repartoUnit(names, p.n, pesos, defecto)[p.i - 1];
}

/* BETA-SOURCES EN VARIOS PROCESOS CUANDO VA ENTERO (2/12/2026). El deploy de Pages de la 4.26.274
   (run 46770859060) murió a los 1395 s con «JavaScript heap out of memory» (~2 GB de heap) en
   beta-sources: el fichero es UN proceso de ~17 000 líneas que acumula memoria test a test (los
   inventarios de mutantes recorren todo el registro), y en local también se murió a mitad. En la CI
   de beta y en el promote no pasaba porque cada job corre un octavo. Subir el heap con NODE_OPTIONS
   solo aplaza el problema hasta que el fichero crezca otro poco, y habría que acordarse en cada
   workflow y en cada máquina; repartirlo en procesos sucesivos usa el MISMO reparto que ya se
   prueba en la CI (BETA_SOURCES_SHARD: la unión de los trozos es el fichero entero) y cada proceso
   empieza con el heap vacío. Con un `--shard` explícito, o con BETA_SOURCES_ONLY (un filtro que
   dejaría trozos vacíos), va en un solo proceso como siempre. */
export const BETA_SOURCES_PROCESOS = 4;

/** @returns {string[]} valores de BETA_SOURCES_SHARD, uno por proceso ("" = el fichero entero) */
export function procesosBetaSources(shard, env = {}) {
  if (shard) return [shard];
  if (env.BETA_SOURCES_ONLY) return [""];
  return Array.from({ length: BETA_SOURCES_PROCESOS }, (_, i) => (i + 1) + "/" + BETA_SOURCES_PROCESOS);
}

/* REPARTO DE BETA-SOURCES POR PESO (11/12/2026, #565: CI de beta < 15 min). Antes cada trozo se
   quedaba «uno de cada N» por orden de aparición, y un solo test (PERSIST91, ~160 s en local) caía
   siempre en el trozo 2 junto a su ración normal: era el más lento de la CI en los runs 48374931035
   (16,8 min) y 48795796001 (16,3 min) con el resto entre 7,5 y 13. Ahora los tests de la tabla
   (scripts/beta-sources-pesos.json, medida con scripts/beta-sources-pesos.mjs) se reparten por LPT
   antes de correr nada, y los que no están (los Catálogo nuevos de cada beta) van, en su orden de
   aparición, al trozo con menos carga en ese momento. Todo es determinista con el mismo fichero y la
   misma tabla, así que cada test cae en uno y solo un trozo: la unión sigue siendo el fichero entero.
   Si la tabla se queda vieja el reparto sigue siendo correcto, solo menos equilibrado: se vuelve a medir. */
/**
 * @param {Record<string, number>} pesos ms por nombre de test
 * @param {number} n trozos
 * @returns {(name: string) => number} trozo (0..n-1) de cada test, llamado en orden de aparición
 */
export function crearRepartoBetaSources(pesos, n) {
  const carga = new Array(n).fill(0), fijo = new Map();
  const valores = Object.values(pesos).sort((a, b) => a - b);
  const defecto = valores.length ? valores[valores.length >> 1] : 1;
  const masVacio = () => { let m = 0; for (let k = 1; k < n; k++) if (carga[k] < carga[m]) m = k; return m; };
  const orden = Object.keys(pesos).map((x, k) => [x, k]).sort((a, b) => pesos[b[0]] - pesos[a[0]] || a[1] - b[1]);
  for (const [x] of orden) { const m = masVacio(); fijo.set(x, m); carga[m] += pesos[x]; }
  return (name) => {
    if (fijo.has(name)) return fijo.get(name);
    const m = masVacio(); fijo.set(name, m); carga[m] += defecto;
    return m;
  };
}
