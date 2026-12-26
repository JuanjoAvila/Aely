/* REPARTO DE LOS E2E POR PESO (2/12/2026, orden suya: CI de beta ≤20 min, #535).
   `--shard=i/N` de Playwright reparte por NÚMERO de tests en orden alfabético, no por tiempo, y sin
   `fullyParallel` un fichero va entero a un worker. Resultado medido en tres runs seguidos de beta
   (46807165853, 46868171610, 46926841885): el trozo 3/8 tardaba 23 min y el 6/8 11, porque al 3 le
   caían juntos fin04-plan-three-way (14 min) y fin04-rename-note-ack (6 min). Ese trozo era el
   cuello de toda la CI (~24 min). Aquí se reparte por FICHERO y por peso (el mismo LPT de los
   unitarios), y a Playwright se le pasa la lista del trozo en vez de `--shard`.
   Pesos: segundos de worker sumados por fichero, media de los runs 49199511568 y 49287226285
   (14/12/2026; si difieren más de un 15 %, el último; primer-dia y subida-ob, que crecen en la 304,
   medidos en local con 4 workers). Los de la vía rápida, el mayor de los runs 51158290732 y 51147184664
   (22/12/2026): sin ellos el trozo 2/2 se estimó en 229 s y tardaba 385. Los ≥20 s; el resto pesa PESO_E2E_DEFECTO, que es su media.
   Los de las listas de la 360 a la 367, medidos en los runs 51766477428 y 51779955026 (25/12/2026): con el defecto, el
   trozo 2/2 de la 360 se estimó en 298 s, tardaba más de 600 y se cortó sin acabar.
   Un spec nuevo entra con el defecto: la unión de los trozos sigue siendo la suite entera, solo menos
   equilibrada; si uno crece mucho, se añade aquí.
   No se activa `fullyParallel`: hay specs que dependen del orden de sus tests. */
import fs from "node:fs";
import { trozoUnit } from "./unit-shards.mjs";
import { medianaPesos } from "./pesos-e2e.mjs";

// Pesos medidos por fichero (segundos de worker, contando reintentos). Se actualizan con
// scripts/pesos-e2e.mjs a partir de la suite entera; un fichero nuevo entra con la mediana, no con 9 s.
export const PESOS_E2E = JSON.parse(fs.readFileSync(new URL("./e2e-pesos.json", import.meta.url), "utf8"));
// Nunca menos de 30: con la suite entera medida la mediana baja (22 el 25/12/2026) y una prueba nueva suele ser de las largas.
export const PESO_E2E_DEFECTO = Math.max(30, medianaPesos(PESOS_E2E));

/** Los specs (rutas «e2e/x.spec.mjs») que le tocan al trozo «i/N». Sin shard, todos. */
export function trozoE2E(specs, shard) {
  return trozoUnit(specs.map((p) => p.replaceAll("\\", "/")), shard, PESOS_E2E, PESO_E2E_DEFECTO);
}

/* WORKERS DE LOS E2E FUNCIONALES EN CI (3/12/2026, CI de beta <15 min). Playwright pone por defecto la
   mitad de los núcleos: en los runners de Actions (4 vCPU) eran 2, y los trozos se iban a 13-19 min
   (run 46990970310) con la máquina medio parada en `waitForTimeout`. Los jobs de e2e ponen
   MC_E2E_WORKERS=4; sin la variable (local) Playwright decide como siempre. Rendimiento NO pasa por
   aquí: se mide con un worker y sin vecinos. */
export function argsWorkersE2E(env = {}) {
  const w = String(env.MC_E2E_WORKERS || "").trim();
  if (!w) return [];
  if (!/^[1-9]\d?$/.test(w)) throw new Error("MC_E2E_WORKERS tiene que ser un entero de 1 a 99 (llegó «" + w + "»)");
  return ["--workers=" + w];
}

/* Ficheros que corren en modo `parallel` (test.describe.configure al principio del spec). Un fichero
   en modo normal va ENTERO a un worker, así que un spec de 14 min (fin04-plan-three-way) era el
   suelo de su trozo hiciera lo que hiciera el resto. Sus tests montan cada uno su propio estado.
   tests/ci-rapida.test.mjs exige que ningún spec más pesado que MAX_SERIE_E2E siga en serie. */
export const E2E_PARALELOS = [
  "e2e/fin04-plan-three-way.spec.mjs",
  "e2e/revisar-beta.spec.mjs",
  "e2e/deudas-metas-edicion-v4.spec.mjs",
  // 12/12/2026: 97 tests en serie que arrancaban hacia la mitad del trozo 5/7 y seguían 5 min con los
  // otros tres workers parados (657 s de reloj con los mismos segundos de worker que el resto).
  "e2e/own-transfer-confirm.spec.mjs",
  // 14/12/2026: pesaba 400 en la tabla, justo en MAX_SERIE_E2E, y en serie hizo 501 s y, con 12 tests
  // más, 914 (runs 49199511568 y 49287226285): el trozo 4/6 acabó 10 min después que el resto.
  "e2e/otra-cuenta.spec.mjs",
  // 23/12/2026: 815 s de worker con sus 12 tests (run 51281330017).
  "e2e/sin-sesion.spec.mjs",
  // 23/12/2026: 564 s de worker con sus 21 tests (run 51282201316).
  "e2e/subida-limite.spec.mjs",
  // 26/12/2026: 785 s de worker con sus 19 tests (runs 51885270012 y 51887231908); con 201 en la tabla, su trozo tardó 1027 s.
  "e2e/tutoriales.spec.mjs",
];
export const MAX_SERIE_E2E = 400;

/* RENDIMIENTO EN DOS MÁQUINAS (12/12/2026, CI de beta <15 min). Va con un worker porque con la CPU
   frenada los vecinos falsean la medida (15/9: 108 ms en compañía, menos a solas). Eso se respeta:
   cada trozo es OTRA máquina, sigue con --workers=1 y sin vecinos, y un fichero nunca se parte, así
   que las comparaciones baseline/memo se miden siempre en el mismo sitio. rendimiento-sostenido son
   6,7 de los 10,6 min, de ahí que dos trozos sean el máximo útil. */
export const E2E_PERF_SHARDS = 2;
export const PESOS_PERF = {
  "e2e/rendimiento-sostenido.spec.mjs": 402,
  "e2e/dashboard-memo-profile.spec.mjs": 90,
  "e2e/rendimiento-tabs.spec.mjs": 79,
  "e2e/tr-emparejado-rendimiento.spec.mjs": 33,
  // Desplazamiento del importe y último fotograma en movimiento a CPU ×6.
  "e2e/recibos-suave.spec.mjs": 28,
  // Mide el fundido fotograma a fotograma con CPU ×4. Un navegador vecino puede
  // ocupar más que la parte intermedia entera, incluso cuando el cierre es correcto.
  "e2e/plan-velo-fundido.spec.mjs": 26,
  // Velocidad del scroll y desfase con el pliegue a CPU ×6.
  "e2e/recibos-ver-menos-sube.spec.mjs": 21,
  // Relación de velocidades entre dos pliegues de distinta altura a CPU ×6.
  "e2e/recibos-despliegue-personas.spec.mjs": 18,
  "e2e/rendimiento.spec.mjs": 15,
  "e2e/inicio-v42-rendimiento.spec.mjs": 9,
};
// También miden fotogramas, aunque sus nombres sean los de una función de
// la app. El reparto no debe depender del peso estimado ni del tipo de ruta.
const POR_FOTOGRAMA = new Set([
  "plan-velo-fundido.spec.mjs",
  "recibos-ver-menos-sube.spec.mjs",
  "recibos-suave.spec.mjs",
  "recibos-despliegue-personas.spec.mjs",
]);
export function esPerf(p) {
  const nombre = p.split(/[\\/]/).pop();
  return POR_FOTOGRAMA.has(nombre) ||
    /^(?:tr-emparejado-rendimiento|dashboard-memo-profile|inicio-v42-rendimiento|rendimiento(?:-(?:tabs|sostenido))?)\.spec\.mjs$/.test(nombre);
}
export function trozoPerf(specs, shard) {
  return trozoUnit(specs.map((p) => p.replaceAll("\\", "/")), shard, PESOS_PERF, PESO_E2E_DEFECTO);
}
