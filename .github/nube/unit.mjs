// Unitarias que citan lo tocado, repartidas entre los nucleos y con tope por fichero. beta-sources va aparte.
import fs from "node:fs";
import { spawn } from "node:child_process";
const TOPE = 6 * 60000, CITA = /shell\.html|04-tab-gastos|07-tab-patri-fijos/;
const paso = {};
for (const m of fs.readFileSync("scripts/run-tests.mjs", "utf8").matchAll(/^\s*\["[^"]+", \["node", (.+?)\]\]/gm)) {
  const a = JSON.parse("[" + m[1] + "]"), f = a.find((x) => x.startsWith("tests/")); if (f) paso[f] = a; }
const cola = fs.readdirSync("tests").filter((f) => f.endsWith(".test.mjs") && f !== "beta-sources.test.mjs").map((f) => "tests/" + f)
  .filter((f) => CITA.test(fs.readFileSync(f, "utf8")) || /relevant-tests|docs-frescura|security|i18n-keys/.test(f));
console.log("UNIT ficheros", cola.length);
const mal = [];
const uno = (f) => new Promise((ok) => {
  const t = Date.now(), p = spawn("node", paso[f] || [f], { stdio: ["ignore", "pipe", "pipe"] }); let s = "", tarde = false;
  p.stdout.on("data", (d) => { s += d; }); p.stderr.on("data", (d) => { s += d; });
  const r = setTimeout(() => { tarde = true; p.kill("SIGKILL"); }, TOPE);
  p.on("close", (c) => { clearTimeout(r); const bien = c === 0 && !tarde; if (!bien) mal.push(f);
    console.log("UNIT", bien ? "ok" : tarde ? "TOPE" : "ROJO " + c, f, Math.round((Date.now() - t) / 1000) + " s" + (paso[f] ? "" : " (sin paso en run-tests)"));
    if (!bien) console.log(s.split("\n").filter((l) => !/^\s*✓/.test(l)).slice(-40).join("\n")); ok(); }); });
await Promise.all([1, 2, 3].map(async () => { while (cola.length) await uno(cola.shift()); }));
console.log("UNIT rojos:", mal.length, mal.join(" ")); process.exit(mal.length ? 1 : 0);
