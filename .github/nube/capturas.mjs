// Guiones de comparacion rama/base y pruebas unitarias asociadas. Datos inventados.
import { spawnSync, spawn } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
import parche from "./base-parche.mjs"; import lista from "./lista.mjs";
const sal = path.resolve(process.argv[2]), base = path.resolve(process.env.RUNNER_TEMP, "base"); fs.mkdirSync(base, { recursive: true }); fs.mkdirSync(sal, { recursive: true });
fs.cpSync("src", base + "/src", { recursive: true }); fs.writeFileSync(base + "/p.diff", parche);
const ap = spawnSync("git", ["apply", "--verbose", "p.diff"], { cwd: base, encoding: "utf8", env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(base) } });
const igual = fs.readFileSync(base + "/src/modules/11-app-main.js", "utf8") === fs.readFileSync("src/modules/11-app-main.js", "utf8");
if (ap.status !== 0 || igual) { console.log("NO se monta la base", ap.stderr); process.exit(1); }
const N = ".github/nube/", trabajos = ["dosmoviles", "dosmoviles-a-tiempo", "minimo", "h1h2", "h3h4", "extra"].map(n => [n, [N + n + ".mjs"]])
  .concat([["plazos-src", [N + "plazos-src.mjs", "--source-ref", "RAMA"]]], ["porset", "setreal"].map(n => ["chatin-" + n, [N + "chatin-h1-" + n + ".mjs", process.cwd()]]),
    lista.map(t => [path.basename(t, ".test.mjs"), [t]]));
const res = [];
const uno = ([n, a]) => new Promise(ok => { const t0 = Date.now(), f = fs.openSync(path.join(sal, n + ".txt"), "w");
  const p = spawn("node", a, { stdio: ["ignore", f, f], env: { ...process.env, BASE_DIR: base } }), r = setTimeout(() => p.kill("SIGKILL"), 5 * 60e3);
  p.on("close", (c, s) => { clearTimeout(r); res.push(`${c ?? s} ${n} ${Math.round((Date.now() - t0) / 1000)}s`); ok(); }); });
const cola = trabajos.slice(); await Promise.all([1, 2, 3, 4].map(async () => { while (cola.length) await uno(cola.shift()); }));
fs.writeFileSync(path.join(sal, "resumen.txt"), res.join("\n")); const mal = res.filter(x => !x.startsWith("0 "));
console.log("trabajos", res.length, "de", trabajos.length, "mal", mal.length, mal.join(" | ")); process.exit(mal.length || res.length !== trabajos.length ? 1 : 0);
