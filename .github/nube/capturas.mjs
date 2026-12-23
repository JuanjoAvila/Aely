/* PESO 3, causa de los tres rojos: la beta publicada y la rama alternadas en la misma máquina, con volcado al atascarse. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync, execSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP; fs.mkdirSync(SAL, { recursive: true });
const sh = (c) => execSync(c, { stdio: "inherit" });
sh("cp -r public " + T + "/pub-rama");
sh(`git worktree add --detach ${T}/b 368ead789 && ln -s $PWD/node_modules ${T}/b/node_modules && cd ${T}/b && node scripts/build-app.mjs && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs`);
// Las dos pruebas tal como cayeron: la de idiomas es la de la beta; la de la pastilla, con el update() a pelo.
sh("git show 368ead789:e2e/categorias-buscar.spec.mjs > e2e/zz-idiomas.spec.mjs");
const ver = fs.readFileSync("e2e/web-version-nueva.spec.mjs", "utf8"), k = ver.indexOf('test("no arranca'), cola = ver.slice(k).replace("await vuelve(page, 31);", "await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });");
if (k < 0 || cola === ver.slice(k)) throw new Error("no casa la pastilla"); fs.writeFileSync("e2e/zz-version.spec.mjs", ver.slice(0, k) + cola);
let cod = fs.readFileSync("e2e/sw-red-cortada.spec.mjs", "utf8");
const volcado = fs.readFileSync(".github/nube/volcado.mjs", "utf8");
cod = cod.replace("async function abre(context, url) {\n  const page = await context.newPage();", () => volcado + "\nasync function abre(context, url) {\n  const page = await context.newPage(); const oido = escucha(context, page);")
  .replace('null, { timeout: 30_000 });\n  await dismissNews(page);\n  await expect(page.locator(".botnav")', () => 'null, { timeout: 30_000 }).catch(async (e) => { await vuelca(page, oido); throw e; });\n  await dismissNews(page);\n  await expect(page.locator(".botnav")')
  .replace("s.corta(ruta)) {", 's.corta(ruta)) { console.log("CORTADA", Date.now(), ruta);');
if (!cod.includes("vuelca(page, oido)") || !cod.includes("escucha(context, page);")) throw new Error("no casa");
fs.writeFileSync("e2e/zz-causa.spec.mjs", cod);
const lin = [];
const corre = (q, args) => { const t0 = Date.now(), r = spawnSync("npx", ["playwright", "test", ...args, "--project=chromium", "--workers=2", "--retries=0"], { env: { ...process.env, MC_E2E_OUTPUT_DIR: T + "/pw-" + q, MC_E2E_REPORT: T + "/pw-" + q + ".json" }, encoding: "utf8", maxBuffer: 1e9 });
  const o = r.stdout + r.stderr; fs.mkdirSync(SAL, { recursive: true }); fs.writeFileSync(path.join(SAL, q + ".txt"), o);
  const l = `${q} EXIT ${r.status} ${(o.match(/^\s*\d+ (?:passed|failed).*$/mg) || []).join(" ").trim()} ${Math.round((Date.now() - t0) / 1000)}s`; console.log(l); lin.push(l); fs.writeFileSync(path.join(SAL, "resumen.txt"), lin.join("\n")); };
for (let i = 0; i < 3; i++) for (const lado of i % 2 ? ["rama", "beta"] : ["beta", "rama"]) {
  sh(`rm -rf public && cp -r ${lado === "rama" ? T + "/pub-rama" : T + "/b/public"} public`);
  corre(`cortada-${lado}-${i}`, ["e2e/zz-causa.spec.mjs", "-g", "con red de principio", "--repeat-each=12"]);
  corre(`version-${lado}-${i}`, ["e2e/zz-version.spec.mjs", "-g", "no arranca", "--repeat-each=2"]);
  if (i < 2) corre(`idiomas-${lado}-${i}`, ["e2e/zz-idiomas.spec.mjs", "-g", "es: con los idiomas de antes"]);
}
fs.copyFileSync(T + "/min.html", "public/index.html");
