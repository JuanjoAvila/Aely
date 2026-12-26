/* Unitarias por máquina (SPEC = clave de T), cuatro a la vez, sobre la página legible. Un trabajo «!» es un mutante: tiene que salir rojo. */
import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), R = process.env.RUNNER_TEMP; fs.mkdirSync(SAL, { recursive: true });
const V330 = "commit:ffed72100", V352 = "commit:44f007d10";
const n = (f, args = [], env = {}, rojo = false) => ({ id: [f, ...args, ...Object.values(env)].join("_").replace(/[^\w.=-]+/g, "-"), f, args, env, rojo });
const mut = (f, a, b, env) => Array.from({ length: b - a + 1 }, (_, i) => n(f, ["--mutante=" + (a + i)], env || {}, true));
const T = JSON.parse(fs.readFileSync(".github/nube/plan.json", "utf8")).trabajos[process.env.SPEC].flatMap(([f, args, env, rojo]) => Array.isArray(rojo) ? mut(f, ...rojo, env) : [n(f, args || [], env || {}, !!rojo)]);
fs.copyFileSync(R + "/legible/index.html", "public/index.html"); fs.copyFileSync(R + "/legible/sw.js", "public/sw.js");
const res = []; const di = (l) => { console.log(l); fs.appendFileSync(path.join(SAL, "salida.txt"), l + "\n"); };
let mal = 0; const cola = T.slice();
const uno = (t) => new Promise((ok) => {
  const t0 = Date.now(), log = path.join(SAL, t.id + ".log"), o = fs.openSync(log, "w");
  const cmd = t.f.startsWith("npm:") ? ["npm", ["run", t.f.slice(4)]] : ["node", [...t.args.filter((a) => a.startsWith("--test-")), t.f, ...t.args.filter((a) => !a.startsWith("--test-"))]];
  const env = { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta", ...t.env }; for (const k of Object.keys(env)) if (k.startsWith("GIT_")) delete env[k];
  const p = spawn(cmd[0], cmd[1], { env, stdio: ["ignore", o, o] }); const reloj = setTimeout(() => { di("CORTADO a los 19 min " + t.id); p.kill("SIGKILL"); }, 19 * 60e3);
  p.on("close", (e) => { clearTimeout(reloj); fs.closeSync(o); const s = fs.readFileSync(log, "utf8");
    const cu = (s.match(/^(?:ℹ|#) (?:pass|fail) \d+/gm) || []).join(" "), rojas = [...new Set((s.match(/^\s*(?:✖|not ok \d+ -|✗|❌) .*$/gm) || []).map((x) => x.trim().replace(/\(\d.*$/, "")))];
    const bien = t.rojo ? e !== 0 && !/no encuentra/.test(s) : e === 0; if (!bien) mal++;
    di(`${bien ? "BIEN" : "MAL "} ${t.rojo ? "mutante " : ""}${t.id} EXIT ${e} ${cu} ${Math.round((Date.now() - t0) / 1000)}s`); if (e) rojas.slice(0, t.rojo ? 4 : 12).forEach((x) => di("      " + x.slice(0, 200)));
    ok(); });
});
await Promise.all([0, 1, 2, 3].map(async () => { while (cola.length) await uno(cola.shift()); }));
di("TOTAL " + T.length + " trabajos, mal " + mal);
fs.copyFileSync(R + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
