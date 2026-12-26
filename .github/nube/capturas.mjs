// SPEC «mut n,n,...»: cada mutante de la prueba nueva, en una carpeta con el codigo ya roto, contra las semillas malas, semillas al azar y las pruebas de metas.
import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process";
const SAL = path.resolve(process.argv[2]), L = process.env.SPEC.split(" ")[1].split(",").map(Number); fs.mkdirSync(SAL, { recursive: true });
const LOG = []; const di = (s) => { console.log(s); LOG.push(s); fs.writeFileSync(path.join(SAL, "salida.txt"), LOG.join("\n")); };
const T = fs.readFileSync("tests/goals-movil-viejo-aportes.test.mjs", "utf8"), MUT = new Function("return " + T.match(/const MUT = (\[[\s\S]*?\n\]);/)[1])();
MUT.push(["(right.g.saved||0)-delMes", "(right.g.saved||0)"]);
const corre = (args, f, env) => new Promise((ok) => { const s = fs.createWriteStream(path.join(SAL, f)), p = spawn(process.execPath, args, { env: Object.assign({}, process.env, env) }); p.stdout.pipe(s, { end: false }); p.stderr.on("data", (x) => s.write(x)); p.on("close", (e) => s.end(() => ok(e))); });
const M = ".github/nube/metas-azar.mjs", MALAS = [
  ["12,61,129,279,301,322,342,372,180,1026,1052,1096,1144,1157,1245,1310,1314,1049,1147,1207,1218,1400,1317", "330", "sinfijar"], ["3087,3217,3044,3164", "330", "dinero"], ["3305,3313,3358,3402,3409,3411,3488,3336,3491,3503,3539", "330", "nombre"],
  ["3612,3722,3742,3867,3634,3642,3678,3690,3705,3718,3780,23724", "330", "borrar"], ["5019,5049,5086,5138,5142,5144,5198,5199,5208,5323,5368,5371,5021,5083,5124,5217,5257,5268,5278,5309", "330", "todo"], ["2053,2081,2116,2130,2140,2052,2067,2087", "14", "sinfijar"], ["2520,2562,2584,2605,2639", "14", "todo"]];
const cola = [];
for (const n of L) {
  const d = path.resolve("..", "mut" + n); fs.mkdirSync(d); fs.cpSync("src", path.join(d, "src"), { recursive: true });
  let toca = 0; for (const f of fs.readdirSync(d + "/src/modules")) { const p = d + "/src/modules/" + f, s = fs.readFileSync(p, "utf8"); if (s.includes(MUT[n][0])) { toca++; fs.writeFileSync(p, s.replace(MUT[n][0], () => MUT[n][1])); } }
  di("mutante " + n + " toca " + toca);
  MALAS.forEach(([s, v, m]) => cola.push([[M, s, "lista", v, m], `m${n}-malas-${v}-${m}.txt`, { I80_FUENTES: d }]));
  for (const t of ["goals-movil-viejo", "goals-avisos", "goals-tabla"]) cola.push([["tests/" + t + ".test.mjs"], `m${n}-${t}.txt`, { AELY_FUENTES: d, AELY_TROZO: "0/1" }]);
  for (const [a, v, m] of [[601, "330", "sinfijar"], [3651, "330", "borrar"], [5401, "330", "todo"], [3451, "330", "nombre"], [3101, "330", "dinero"], [22551, "14", "todo"]]) cola.push([[M, String(a), "50", v, m], `m${n}-azar-${a}-${v}-${m}.txt`, { I80_FUENTES: d }]);
}
await Promise.all([0, 1, 2, 3].map(async () => { for (let t; (t = cola.shift());) { const a = Date.now(), e = await corre(...t); di("EXIT " + e + " " + t[1] + " " + Math.round((Date.now() - a) / 1e3) + " s"); } }));
