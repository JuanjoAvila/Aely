/* Capturas de la bienvenida y los dos guiados en es/en/ca, y las unitarias asociadas. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync, spawn } from "node:child_process"; import { pathToFileURL } from "node:url";
const SAL = path.resolve(process.argv[2]); fs.mkdirSync(SAL, { recursive: true });
let mal = 0;
for (const t of ["i18n-keys","sin-cuenta-textos","relevant-tests","sw-trozos-sin-red","auth-disposal-fit","auth-disposal","presupuesto-rendimiento"]) {
  const r = spawnSync("node", ["tests/" + t + ".test.mjs"], { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status) mal++; fs.appendFileSync(SAL + "/unitarias.txt", t + " EXIT " + r.status + "\n"); fs.writeFileSync(SAL + "/u-" + t + ".txt", r.stdout + r.stderr);
}
const sv = spawn("npx", ["--yes", "serve", "public", "-l", "4990"], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 9000));
const { chromium } = await import(pathToFileURL(path.resolve("node_modules/@playwright/test/index.mjs")));
const { seedLoggedInDashboard } = await import(pathToFileURL(path.resolve("e2e/fixtures.mjs")));
const b = await chromium.launch(), T = { es: "tutoriales", en: "tutorials", ca: "tutorials" };
for (const lg of ["es", "en", "ca"]) try {
  const abre = async () => { const c = await b.newContext({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 }, serviceWorkers: "block", locale: { es: "es-ES", en: "en-GB", ca: "ca-ES" }[lg] }), p = await c.newPage(); p.setDefaultTimeout(20000); p.on("pageerror", (e) => fs.appendFileSync(SAL + "/errores.txt", lg + " " + e.message + "\n")); return p; };
  const foto = (p, n) => p.screenshot({ path: SAL + "/" + lg + "-" + n + ".png" });
  let p = await abre(); await p.goto("http://localhost:4990/"); await p.waitForSelector(".tt-hola .h-bot .btn.pri"); await p.waitForFunction(() => !document.getElementById("mc-load"));
  for (let i = 0; i < 5; i++) { await p.waitForTimeout(2600); await foto(p, "hola" + i); if (i < 4) await p.locator(".tt-hola .h-bot .btn.pri").click(); }
  p = await abre(); await seedLoggedInDashboard(p, { settings: { autoPrices: false, theme: lg === "ca" ? "light" : "green", lang: lg } }); await p.goto("http://localhost:4990/"); await p.waitForFunction(() => !document.getElementById("mc-load"));
  await p.waitForTimeout(1500); await p.locator(".v4-avatar:visible").first().click(); await p.locator('[data-act="perfil-ajustes"]').click();
  await p.locator(".settings-push.open input").first().fill(T[lg]); await p.locator(".settings-push.open").getByText({ es: "Tutoriales", en: "Tutorials", ca: "Tutorials" }[lg], { exact: true }).click();
  for (const [id, n] of [["banco", 7], ["gasto", 4]]) { await p.waitForTimeout(1500); await foto(p, id + "-lista"); await p.locator('.tt [data-tu="' + id + '"]').click();
    for (let i = 0; i < n; i++) { await p.waitForTimeout(3200); await foto(p, id + i); await p.locator(".tt .boc button").last().click(); }
    await p.waitForTimeout(3500); await foto(p, id + "-fin"); }
} catch (e) { mal++; fs.appendFileSync(SAL + "/errores.txt", lg + " " + e.message.slice(0, 500) + "\n"); }
await b.close(); sv.kill();
/* ROTAS A POSTA: cada una tiene que poner en rojo su prueba. */
const T1 = "src/lazy/tutoriales.js", A1 = "src/lazy/tutoriales-ardilla.js", APP = "src/modules/11-app-main.js";
const fin = 'const termina=(id,r)=>{';
const ROTAS = [
  ["la guía guarda el gasto", T1, fin, fin + 'if(r.hecho&&id==="gasto"){ const x=JSON.parse(localStorage.getItem("micartera_v3_exp")||"[]");localStorage.setItem("micartera_v3_exp",JSON.stringify([{id:"roto",amount:1.5}].concat(x))); }', "Apunta un gasto"],
  ["la guía pulsa y la hoja escribe en la app", T1, 'state:estado,set:nada', 'state:estado,set:()=>localStorage.setItem("micartera_v3_exp","[1]")', "Apunta un gasto", 'if(c==="apuntar")abreApuntar(true);', 'if(c==="apuntar"){ abreApuntar(true);setTimeout(()=>hoja&&document.querySelector(".v4-exp-sheet .v4-cta").click(),2500); }'],
  ["la guía llama al servidor del banco", T1, 'const alDia=async()=>{', 'const alDia=async()=>{ fetch("/functions/v1/roto").catch(()=>{});', "Conecta tu banco"],
  ["la guía añade una cuenta", T1, fin, fin + 'if(r.hecho&&id==="banco"){ const x=JSON.parse(localStorage.getItem("micartera_v3"));x.accounts=(x.accounts||[]).concat([{id:"roto"}]);localStorage.setItem("micartera_v3",JSON.stringify(x)); }', "Conecta tu banco"],
  ["la pantalla escondida se come el toque", A1, 'transform:none;visibility:inherit', 'transform:none;visibility:visible', "Conecta tu banco"],
  ["al salir no se vuelve a Ajustes", APP, 'setTutOpen(false); setDrawerOpen(true);', 'setTutOpen(false);', "a medias"],
];
const MIN = fs.readFileSync("public/index.html"), RS = SAL + "/rotas.txt";
const corre = (g) => spawnSync("npx", ["playwright", "test", "e2e/tutoriales.spec.mjs", "-g", g, "--project=chromium", "--retries=0", "--reporter=line", "--output=/tmp/pw"], { encoding: "utf8", maxBuffer: 1 << 28 });
for (const [n, f, a, z, g, a2, z2] of ROTAS) {
  const o = fs.readFileSync(f, "utf8"); let c = o.replace(/\r\n/g, "\n"); const hay = c.includes(a) && (!a2 || c.includes(a2));
  c = c.replace(a, () => z); if (a2) c = c.replace(a2, () => z2); fs.writeFileSync(f, c);
  const bl = spawnSync("node", ["scripts/build-app.mjs"], { encoding: "utf8" }), r = corre(g); fs.writeFileSync(f, o);
  if (!hay || bl.status || !r.status) mal++;
  const e = (r.stdout.match(/Error: .*|^\s+> \d+ \|.*/gm) || []).slice(0, 3).join(" / ");
  fs.appendFileSync(RS, (!hay ? "SIN PONER " : bl.status ? "SIN BUILD " : r.status ? "ROJA como toca " : "VERDE, MAL ") + n + " -> " + e + "\n");
}
spawnSync("node", ["scripts/build-app.mjs"]); const r = corre("."); if (r.status) mal++; fs.appendFileSync(RS, "sin romper: EXIT " + r.status + "\n");
fs.writeFileSync("public/index.html", MIN); process.exit(mal ? 1 : 0);
