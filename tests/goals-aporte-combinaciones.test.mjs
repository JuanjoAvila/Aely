/* TODAS LAS MEZCLAS DE QUITAR UNA META Y USARLA EN EL OTRO MÓVIL (24/12/2026). Los casos sueltos de goals-aporte-concurrente no
   vieron que, al volver, la meta podía perder una reserva que la nube sí tenía (100 y salía 50): hacían falta dos móviles asentando
   el mismo mes. Aquí se generan: quién reserva, quién la quita, qué falla en la red, si el aporte ya había subido y quién
   sincroniza antes. Siempre: lo guardado en cada meta = lo suyo + sus asientos, y ningún gasto cambia.
   AELY_FUENTES=<carpeta> prueba otra versión; AELY_TROZO=i/n reparte los casos: la suite corre uno de cada cinco (salteados, tocan todas las opciones) y 0/1 los 192. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { DUENO, asienta, copia, leeFuentes, leida, movil, nube, uuid } from "./helpers/metas-moviles-fixture.mjs";

const F = leeFuentes(process.env.AELY_FUENTES || undefined);
const META = { id: "g-viaje", name: "Viaje inventado", emoji: "🎯", target: 600, saved: 15, deadline: null, monthly: 50, color: "#5FD08A", createdAt: "2026-11-01T10:00:00.000Z", done: false, doneAt: null };
const OTRA = Object.assign({}, META, { id: "g-otra", name: "Otra inventada", saved: 120 });
const SUYO = { [META.id]: 15, [OTRA.id]: 120 };
const GASTOS = [40, 25.5, 12.3].map((importe, i) => ({ id: uuid(i + 1), user_id: DUENO, fecha: "2026-10-2" + i + "T10:00:00.000Z", importe, comercio: "Comercio inventado " + i, cat: "otros", source: "ob:sabadell#refref-" + i, no_card: false, nota: null, nota_edit: false }));
const semilla = () => ({ _historyOwner: DUENO, _savedAt: 1000, accounts: [], debts: [], investments: [], fixed: [], assets: [], oneoffs: [], flows: [], budget: 1000, goals: [copia(META), copia(OTRA)], settings: { reservaRules: [] }, reservaLog: [], deleted: [], deletedAt: {} });

const regla = (m, sv, id, r) => m.set((s) => m.c.applyReservaMensual(m.c.metaReservaSync(s, id, true, 50, r), sv.ahora, r));
const mes = (m, sv) => m.set((s) => m.c.applyReservaMensual(s, sv.ahora));
// `q` es quien quita la meta y `u` quien le aporta.
const RESERVA = {
  "nadie reserva": () => {},
  "reserva quien la quita": (q, u, sv) => regla(q, sv, META.id, "r-q"),
  "reserva quien aporta": (q, u, sv) => regla(u, sv, META.id, "r-u"),
  "los dos asientan el mismo mes": (q, u, sv) => { mes(q, sv); mes(u, sv); },
  "quien aporta en esta y quien quita en la otra": (q, u, sv) => { regla(u, sv, META.id, "r-u"); regla(q, sv, OTRA.id, "r-q"); },
  "quien quita en esta y quien aporta en la otra": (q, u, sv) => { regla(q, sv, META.id, "r-q"); regla(u, sv, OTRA.id, "r-u"); },
};
const RED = ["bien", "se pierde la respuesta de quien quita", "se pierde la respuesta de quien aporta", "quien quita, sin red"];
const casos = [];
for (const r of Object.keys(RESERVA)) for (const red of RED) for (const sube of [true, false]) for (const orden of [0, 1]) for (const antes of [true, false]) casos.push({ r, red, sube, orden, antes });

function revisa(sv, m) {
  const metas = leida(sv).goals, log = leida(sv).reservaLog;
  assert.deepEqual(metas.map((g) => g.id).sort(), [OTRA.id, META.id].sort(), "la meta con un aporte vuelve");
  for (const g of metas) {
    const suma = log.filter((l) => l.goalId === g.id && l.amount > 0 && !l.releaseOf).reduce((n, l) => n + (l.aportado ?? l.amount), 0);
    assert.equal(g.saved, SUYO[g.id] + suma, g.id + ": lo suyo más sus asientos");
  }
  assert.equal(new Set(log.map((l) => l.id)).size, log.length, "ningún asiento repetido");
  const ordena = (l) => copia(l).sort((a, b) => a.id < b.id ? -1 : 1);
  for (const x of m) {
    assert.deepEqual(ordena(x.estado().goals), ordena(metas), "cada móvil dice lo que la nube");
    assert.deepEqual(ordena(x.estado().reservaLog), ordena(log));
    assert.deepEqual(copia(x.estado().expenses).map((e) => [e.id, e.amount, e.goalId || null]).sort(), GASTOS.map((g, i) => [g.id, g.importe, i ? null : META.id]).sort());
  }
  assert.deepEqual(sv.gastos.map((g) => [g.id, g.importe]), GASTOS.map((g) => [g.id, g.importe]));
}

const [i, n] = (process.env.AELY_TROZO || "0/5").split("/").map(Number);
casos.forEach((k, j) => { if (j % n === i) test([k.r, "red " + k.red, k.sube ? "aporte subido" : "aporte sin subir", k.orden ? "primero quien aporta" : "primero quien quita", k.antes ? "aporta antes" : "aporta después"].join(" · "), async () => {
  const sv = nube(semilla(), GASTOS), q = await movil(sv, F), u = await movil(sv, F), m = k.orden ? [u, q] : [q, u];
  await asienta(sv, m);
  // El mes que asientan los dos necesita una regla de antes, ya en los dos móviles.
  if (k.r === "los dos asientan el mismo mes") { regla(q, sv, META.id, "r-0"); await asienta(sv, [q, u]); sv.pasa(35 * 864e5); }
  RESERVA[k.r](q, u, sv);
  if (k.red === RED[3]) q.red.corta = true;
  if (k.red === RED[1]) q.red.pierde = true;
  if (k.red === RED[2]) u.red.pierde = true;
  if (k.antes) u.aporta(uuid(1), META.id);
  await q.sube(); q.borraEnPlan(META.id); await q.sube();
  if (!k.antes) u.aporta(uuid(1), META.id);
  if (k.sube) await u.subeMarcas();
  if (k.orden) await u.sube();
  q.red.corta = false;
  for (const x of m) { await x.lee(); await x.sube(); }
  await u.subeMarcas(); await asienta(sv, m);
  revisa(sv, m);
  // Repetir la sincronización no mueve nada ni vuelve a subir.
  const foto = JSON.stringify([sv.fila, sv.gastos]), subidas = sv.subidas;
  for (const x of m) { await x.lee(); await x.gastos(); await x.sube(); }
  assert.equal(JSON.stringify([sv.fila, sv.gastos]), foto); assert.equal(sv.subidas, subidas);
}); });
