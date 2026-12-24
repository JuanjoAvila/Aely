#!/usr/bin/env node
/**
 * El día de Madrid de cada gasto, sin preguntar a Intl (24/12/2026).
 *
 * Al abrir, la app saca el día de Madrid de cada gasto: con 6.000, Intl alargaba justo el primer
 * dibujo, que es el atasco que se nota en un móvil. `mcIsoDe` lo resuelve ahora con la hora UTC
 * salvo en la única que depende del cambio de hora. Una fecha corrida un día es un gasto en otro
 * mes, así que aquí se compara con Intl hora a hora; y se cuenta que Intl casi no se llame.
 */
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { mcIsoDe } = loadPureLogicFromFile(path.join(root, "public/index.html"));
const H = 36e5, dia = { year: "numeric", month: "2-digit", day: "2-digit" }, mes = { year: "numeric", month: "2-digit" };
const fmt = (timeZone, o) => new Intl.DateTimeFormat("en-CA", { timeZone, ...o });

// Hora a hora, en su primer y su último milisegundo: el cambio de día y los dos cambios de hora caen siempre en punto.
for (const [zona, o] of [["Europe/Madrid", dia], ["Europe/Madrid", mes], ["UTC", dia], ["America/New_York", dia]]) {
  const f = fmt(zona, o), bueno = fmt(zona, o);
  for (const [a, z] of [[1979, 1982], [1995, 1997], [2024, 2036]]) {
    for (let t = Date.UTC(a, 0, 1); t < Date.UTC(z, 0, 1); t += H) {
      for (const x of [t, t + H - 1]) if (mcIsoDe(f, x) !== bueno.format(x)) assert.fail(`${zona} ${new Date(x).toISOString()}: ${mcIsoDe(f, x)} y es ${bueno.format(x)}`);
    }
  }
}
assert.equal(mcIsoDe(fmt("Europe/Madrid", dia), new Date("2026-08-31T22:30:00Z")), "2026-09-01", "también con un Date");
assert.throws(() => mcIsoDe(fmt("Europe/Madrid", dia), NaN), "una fecha que no lo es sigue fallando, no da un día inventado");

// 6.000 gastos repartidos por todas las horas: Intl solo contesta a los de las 22:00 UTC (uno de cada 24).
let veces = 0;
const cuenta = fmt("Europe/Madrid", dia), limpio = fmt("Europe/Madrid", dia);
Object.defineProperty(cuenta, "format", { value: (x) => { veces++; return limpio.format(x); } });
for (let i = 0; i < 6000; i++) mcIsoDe(cuenta, Date.UTC(2026, 0, 1) + i * H);
assert.equal(veces, 250, "Intl se vuelve a llamar por cada gasto al abrir");
console.log("día de Madrid sin Intl: igual que Intl hora a hora, y 250 llamadas de 6.000");
