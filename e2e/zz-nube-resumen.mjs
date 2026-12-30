// TEMPORAL: tabla de la sonda.
import fs from "node:fs";
const L = fs.readdirSync("test-results").filter((f) => /^sonda-.*jsonl$/.test(f)).flatMap((f) => fs.readFileSync("test-results/" + f, "utf8").trim().split("\n").map((l) => JSON.parse(l)));
const g = {}; for (const o of L.filter((o) => o.caso === "desliza")) (g[[o.android, o.ritmo, o.letra, o.reduce].join(" ")] ||= []).push(o);
const n = (a, f) => a.filter(f).length;
for (const [k, a] of Object.entries(g)) console.log(`TABLA ${k} | n=${a.length} | lee bien ${n(a, (o) => o.lee === -Math.round(o.a15.ancho))} | pasa de la vecina ${n(a, (o) => o.pasaDeLaVecina)} | a 1,5 s en plan ${n(a, (o) => o.a15.pestana === "plan" && Math.abs(o.a15.pag - 2) < .01)} | a 3 s en plan ${n(a, (o) => o.a30.pestana === "plan" && Math.abs(o.a30.pag - 2) < .01)} | finales ${[...new Set(a.map((o) => o.a30.pestana + "@" + o.a30.pag))]} | max ${Math.max(...a.map((o) => o.max))} | lee ${a.map((o) => o.lee)} | gesto ms ${a.map((o) => Math.round(o.gesto))}`);
const b = L.filter((o) => o.caso === "barra"); if (b.length) console.log(`TABLA barra android=${b[0].android} | n=${b.length} | con clic de mas ${n(b, (o) => o.n > 2)} | menos ${n(b, (o) => o.n < 2)} | acaba en cartera ${n(b, (o) => o.vueltas.every((v) => v.pestana === "cartera" && Math.abs(v.pag - 3) < .01))}`);
