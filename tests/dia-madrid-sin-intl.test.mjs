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
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { mcIsoDe } = loadPureLogicFromFile(path.join(root, "public/index.html"));
const H = 36e5, dia = { year: "numeric", month: "2-digit", day: "2-digit" }, mes = { year: "numeric", month: "2-digit" };
const fmt = (timeZone, o) => new Intl.DateTimeFormat("en-CA", { timeZone, ...o });
if (process.env.MC_DIA_ZONA) { contraLaDeSiempre(process.env.MC_DIA_ZONA); process.exit(0); }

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

/* CONTRA LA FUNCIÓN DE SIEMPRE, entera: decide en qué MES cae un gasto. La misma app dos veces, una con el atajo quitado, y
   por donde entra el dinero: el día, el mes y el inicio de mes de un instante y el de cada forma de escribir una fecha. Con
   el móvil en cinco zonas, que una fecha sin zona se lee en la hora del aparato. */
function contraLaDeSiempre(zona) {
  const html = fs.readFileSync(path.join(root, "public/index.html"), "utf8"), atajo = "if(h!==22){";
  assert.equal(html.split(atajo).length, 2, "no encuentro el atajo para quitarlo");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mc-dia-")), vieja = path.join(dir, "index.html");
  fs.writeFileSync(vieja, html.replace(atajo, "if(false){"));
  const A = loadPureLogicFromFile(path.join(root, "public/index.html")), B = loadPureLogicFromFile(vieja);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(new Date(2026, 0, 15).getTimezoneOffset(), { "Europe/Madrid": -60, UTC: 0, "America/Los_Angeles": 480, "Pacific/Auckland": -780, "Asia/Kolkata": -330 }[zona], "el aparato no está en " + zona);
  Date.now = () => Date.UTC(2026, 11, 31, 23, 15); // una fecha rota cuenta como «ahora»: el mismo para las dos
  let n = 0;
  const que = (L, x) => { try { const p = L.madridYmdParts(x); return p.ym + "-" + p.d + "|" + L.inicioDeMesMs(x); } catch (e) { return "falla " + e.name; } };
  const igual = (x, txt) => { n++; const a = que(A, x), b = que(B, x); if (a !== b) assert.fail(`${zona} ${txt || new Date(x).toISOString()}: ${a} y era ${b}`); };
  const texto = (v) => { const a = A.dateMs(v), b = B.dateMs(v); assert.ok(Object.is(a, b), "dateMs " + v); igual(a, JSON.stringify(v)); };
  const h = (o) => String(o).padStart(2, "0");
  // Cada hora, en su primer y su último milisegundo. MC_DIA_ENTERO=1 pasa de 2015 a 2040 (medio minuto).
  const [de, al] = process.env.MC_DIA_ENTERO ? [2015, 2040] : [2025, 2027];
  for (let t = Date.UTC(de, 0, 1); t < Date.UTC(al + 1, 0, 1); t += H) { igual(t); igual(t + H - 1); }
  for (let a = de; a <= al; a++) {
    // Cada minuto de las tres horas de antes y de después de los dos cambios de hora.
    const cambio = (m) => { const u = new Date(Date.UTC(a, m + 1, 0, 1)); return +u - u.getUTCDay() * 864e5; };
    for (const c of [cambio(2), cambio(9)]) for (let k = -180; k <= 180; k++) for (const x of [c + k * 6e4, c + k * 6e4 + 59999]) igual(x);
    // Cada día, como lo escriben el banco, un extracto y la app: solo el día, con Z, con desfase y sin zona.
    for (let d = Date.UTC(a, 0, 1); d < Date.UTC(a + 1, 0, 1); d += 864e5) {
      const f = new Date(d).toISOString().slice(0, 10), [y, m, dd] = f.split("-");
      for (const v of [f, `${dd}/${m}/${y}`, `${+dd}/${+m}/${y.slice(2)}`, `${dd}-${m}-${y}`, y + m + dd]) texto(v);
      for (const hh of [0, 1, 2, 3, 12, 21, 22, 23]) for (const z of ["", "Z", "+01:00", "+02:00", "-05:00", "+0530"]) texto(`${f}T${h(hh)}:${hh % 2 ? "59:59.999" : "00:00"}${z}`);
      texto(`${f} 23:30`); texto(`${f} 22:15:00+00`);
    }
  }
  for (const v of ["", " ", null, undefined, "—", "ayer", "2026-13-45", "2026-02-30", "2026-02-30T10:00:00Z", "31/02/2026", "0000-00-00", "2026", "2026-12", "T10:00", "NaN", NaN, Infinity, 0, -1, 1, 4e15, {}, [], true, "1969-12-31T23:30:00Z", "1979-12-31T23:30:00Z", "2099-12-31T23:30:00Z"]) { texto(v); igual(v, String(v)); }
  for (const v of [new Date(NaN), new Date("2026-08-31T22:30:00Z")]) igual(v, String(v));
  console.log(`   ${zona}: ${n} comparaciones, 0 diferencias`);
}
for (const zona of ["Europe/Madrid", "UTC", "America/Los_Angeles", "Pacific/Auckland", "Asia/Kolkata"]) {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, TZ: zona, MC_DIA_ZONA: zona }, encoding: "utf8", windowsHide: true });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  process.stdout.write(r.stdout);
}
console.log("día de Madrid sin Intl: igual que Intl hora a hora, y 250 llamadas de 6.000");
