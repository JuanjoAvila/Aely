/* 1) pruebas de Node sobre la pagina legible; 2) la prueba de la hoja con el 14 de la 338, que tiene que salir roja. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, BASE = "2ed38bcc8", M = "src/modules/14-v4-screens.js", P = "public/index.html";
fs.mkdirSync(SAL, { recursive: true }); let mal = 0;
const corre = (n, c, a) => { const r = spawnSync(c, a, { encoding: "utf8", maxBuffer: 1e9 }), o = r.stdout + r.stderr; fs.writeFileSync(path.join(SAL, n + ".txt"), o); console.log(n, "EXIT", r.status, o.slice(-700)); return { e: r.status, o }; };
const bien = (n, ok) => { console.log(ok ? "BIEN" : "MAL", n); if (!ok) mal++; };
const min = fs.readFileSync(P), nuevo = fs.readFileSync(M);
fs.copyFileSync(path.join(T, "legible/index.html"), P);
bien("sintaxis", corre("sintaxis", "node", ["scripts/check-syntax.mjs"]).e === 0);
for (const x of ["recibo-vuelve-su-dia", "recibos-t4-book-edit-state", "recibos-renombrar", "deudas-metas-edicion", "limite-sugerido", "fin04-plan-three-way", "relevant-tests", "i18n-keys", "security"])
  bien(x, corre(x, "node", [`tests/${x}.test.mjs`]).e === 0);
const viejo = spawnSync("git", ["show", BASE + ":" + M], { maxBuffer: 1e9 });
bien("trae el 14 de la 338", viejo.status === 0); fs.writeFileSync(M, viejo.stdout);
bien("build 338", corre("build338", "npm", ["run", "build"]).e === 0);
const r = corre("rojo338", "npx", ["playwright", "test", "e2e/recibo-vuelve-su-dia.spec.mjs", "--project=chromium", "--retries=0", "--output=" + path.join(T, "rojo")]);
bien("e2e roja en la 338 por el motivo bueno", r.e !== 0 && />\s*\d+ \|\s+await expect\(page\.getByTestId\("rp4-scope"\)\)\.toBeVisible/.test(r.o.replace(/\x1b\[[0-9;]*m/g, "")));
/* 3) cada prueba nueva, roja al quitar justo su arreglo. */
const txt = nuevo.toString("utf8");
const ALC = [['const caduca=importa&&(scope==="mes"?!conScope||marcadoLuego(vivo):otroMes&&!conScope&&pregunta(y,m,today));', "const caduca=false;"],
  ['const sc=importa&&scope!=="desde"?scope:"desde";', 'const sc=conScope?scope:"desde";'], ["if(!e||!importa) return true;", "return true;"]];
for (const [n, cambia, g, ancla] of [
  ["sin-marca", [["||fixedMarcadoAMano(e,abierta.y,abierta.m)!=null", ""]], "marcado pagado a mano", 'rp4-scope"\\)\\)\\.toHaveCount\\(0'],
  ["sin-mes", [["const [abierta,setAbierta]=useState({y:y,m:m,marcado:false});", "const abierta={y:y,m:m,marcado:false},setAbierta=function(){};"]], "abierta en octubre", 'Solo octubre" \\}\\)\\.click'],
  ["alcance-mes", ALC, "se cobra y ya es noviembre", 'Solo noviembre"\\)\\)\\.toHaveAttribute'],
  ["alcance-toque", ALC, "se cobra justo al guardar", 'rp4-scope-pagado"\\)\\)\\.toHaveText']]) {
  let t = txt; for (const [de, a] of cambia) { bien(n + ": el trozo esta una vez", t.split(de).length === 2); t = t.replace(de, () => a); }
  fs.writeFileSync(M, t);
  bien(n + ": build", corre("build-" + n, "npm", ["run", "build"]).e === 0);
  const q = corre("rojo-" + n, "npx", ["playwright", "test", "e2e/recibo-vuelve-su-dia.spec.mjs", "-g", g, "--project=chromium", "--retries=0", "--output=" + path.join(T, "rojo-" + n)]);
  bien(n + ": e2e roja por el motivo bueno", q.e !== 0 && new RegExp(">\\s*\\d+ \\|.*" + ancla).test(q.o.replace(/\x1b\[[0-9;]*m/g, "")));
}
/* 4) como se ve la hoja cuando vuelve a preguntar. */
fs.writeFileSync(M, nuevo); bien("build foto", corre("build-foto", "npm", ["run", "build"]).e === 0);
const E = "e2e/recibo-vuelve-su-dia.spec.mjs", spec = fs.readFileSync(E, "utf8"), L = '  await expect(alcance(page, "Solo octubre")).toBeDisabled();\n';
bien("foto: el sitio esta una vez", spec.split(L).length === 2);
fs.writeFileSync(E, spec.replace(L, () => L + "  await page.screenshot({ path: " + JSON.stringify(path.join(SAL, "repregunta.png")) + " });\n"));
bien("foto", corre("foto", "npx", ["playwright", "test", E, "-g", "se cobra justo al guardar", "--project=chromium", "--retries=0", "--output=" + path.join(T, "foto")]).e === 0); fs.writeFileSync(E, spec);
fs.writeFileSync(M, nuevo); fs.writeFileSync(P, min);
console.log("MAL", mal); process.exit(mal ? 1 : 0);
