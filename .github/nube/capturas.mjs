/* Servidor de cuentas de Supabase DE VERDAD, levantado aquí con Docker y su CLI, sin claves ni enlace al proyecto real.
   La app es la misma página que se publicaría (minificada y sellada), la 330 y la 343. Su dirección de la nube se manda a un
   proxy de esta máquina, que cambia la clave pública por la del servidor local. Cuentas y contraseñas inventadas. */
import fs from "node:fs"; import path from "node:path"; import http from "node:http"; import https from "node:https"; import { spawnSync } from "node:child_process"; import { createHash } from "node:crypto";
import { chromium, expect } from "@playwright/test"; import PARCHE from "./atras-parche.mjs"; import { gastosSeccion, gastosAbreGasto, padTeclea } from "../../e2e/fixtures.mjs";
const VN = fs.readFileSync("VERSION", "utf8").trim(), VA = "4.26.399"; // la que se sube y el número del ensayo de vuelta atrás
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, RAIZ = process.cwd(); fs.mkdirSync(SAL, { recursive: true });
const L = [], di = (l) => { console.log(l); L.push(l); fs.writeFileSync(path.join(SAL, "salida.txt"), L.join("\n") + "\n"); };
const sh = (c, o = {}) => { const r = spawnSync("bash", ["-c", c], { encoding: "utf8", maxBuffer: 1 << 28, ...o }); if (r.status !== 0 && !o.suave) { di("FALLA: " + c.slice(0, 120)); di((r.stdout + r.stderr).slice(-3000)); process.exit(3); } return r.stdout; };
const NUBE = /SUPABASE_URL: "https:\/\/([^"]+)"/.exec(fs.readFileSync("src/modules/00-core.js", "utf8"))[1], CLAVE_APP = /SUPABASE_ANON_KEY: "([^"]+)"/.exec(fs.readFileSync("src/modules/00-core.js", "utf8"))[1];
const PUERTO = 4400, APP = "http://localhost:" + PUERTO + "/Aely/", API = "http://127.0.0.1:54321", BUZON = "http://127.0.0.1:54324";
// Desde aquí ningún proceso de la máquina puede llegar al proyecto real.
sh(`echo "127.0.0.1 ${NUBE}" | sudo tee -a /etc/hosts >/dev/null; getent hosts ${NUBE} | grep -q '^127'`);

/* 1. Las dos páginas, como deploy.yml. La huella tiene que ser la del paquete ya mirado en el PC. */
const PAG = {};
for (const [n, sha, huella] of [["330", "ffed721008921b69897b0c7c2fe115302f948a81", "cd15a31455c1c6810845be9211148eda99c03aa5850c240fc321fe67ba213d21"], ["343", "HEAD", ""]]) {
  const d = path.join(T, "p" + n);
  sh(`git clone -q --shared --no-checkout . ${d} && cd ${d} && git checkout -q $(git -C ${RAIZ} rev-parse ${sha}) && ln -s ${RAIZ}/node_modules node_modules && node scripts/build-app.mjs && node scripts/stamp-version.mjs && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs`);
  const h = createHash("sha256").update(fs.readFileSync(d + "/public/index.html")).digest("hex"); di(`pagina ${n}: ${h} ${!huella ? VN : h === huella ? "la misma que la probada el 23/12" : "DISTINTA"}`);
  if (huella && h !== huella) process.exit(4); PAG[n] = d + "/public";
}

if (process.env.SPEC === "4") { // CONTROL: la candidata sin mcVersionEntera, para que la mezcla sí llegue a correr
  const d = path.join(T, "p343sin"), g = "src/modules/12-boot.js";
  sh(`git clone -q --shared --no-checkout . ${d} && cd ${d} && git checkout -q $(git -C ${RAIZ} rev-parse HEAD) && sed -i 's/^function mcVersionEntera(sigue){$/function mcVersionEntera(sigue){ return sigue();/' ${g} && grep -q 'sigue){ return sigue();' ${g} && ln -s ${RAIZ}/node_modules node_modules && node scripts/build-app.mjs && node scripts/stamp-version.mjs && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs`);
  PAG["343sin"] = d + "/public"; di("pagina 343 sin la protección: hecha");
}
{ // la vuelta atrás, la misma que se publicaría (a40fa36e4): 330 con número nuevo, sin la marca de la 343, con el día 1 y el corte de red
  const d = path.join(T, "patras"); fs.writeFileSync(path.join(T, "atras.patch"), PARCHE);
  sh(`git clone -q --shared --no-checkout . ${d} && cd ${d} && git checkout -q $(git -C ${RAIZ} rev-parse HEAD) && git restore --source=ffed721008921b69897b0c7c2fe115302f948a81 --staged --worktree -- . && git apply --whitespace=nowarn ${T}/atras.patch && grep -qx ${VA} VERSION && grep -q mcVersionEntera src/modules/12-boot.js && ln -s ${RAIZ}/node_modules node_modules && node scripts/build-app.mjs && node scripts/stamp-version.mjs && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs`);
  di("pagina vuelta atrás: " + createHash("sha256").update(fs.readFileSync(d + "/public/index.html")).digest("hex").slice(0, 12)); PAG.atras = d + "/public";
}
const LIB = "fdd149b3183cbc9b80e622a85d8960267a2160cc94d978bc19367f35e4041b87"; // supabase.min.js publicado hoy (4.26.330)
for (const n in PAG) { const h = createHash("sha256").update(fs.readFileSync(PAG[n] + "/vendor/supabase.min.js")).digest("hex"); di(`libreria ${n}: ${h.slice(0, 12)} ${h === LIB ? "la misma que la publicada" : "DISTINTA de la publicada"}`); if (h !== LIB) process.exit(7); }

/* 2. Supabase local. Se quitan tres migraciones: programan tareas y una de ellas llama al proyecto real. */
const SB = path.join(T, "sb"); fs.mkdirSync(SB);
sh(`curl -fsSL -o ${T}/sb.tgz https://github.com/supabase/cli/releases/download/v3.2.0/supabase_linux_amd64.tar.gz && mkdir -p ${T}/bin && tar -xzf ${T}/sb.tgz -C ${T}/bin && cd ${SB} && ${T}/bin/supabase --version && ${T}/bin/supabase init </dev/null`);
const cfgF = SB + "/supabase/config.toml"; let cfg = fs.readFileSync(cfgF, "utf8");
const pon = (k, v) => { const re = new RegExp("^\\s*#?\\s*" + k + "\\s*=.*$", "m"); if (!re.test(cfg)) { di("config sin " + k); return; } cfg = cfg.replace(re, () => k + " = " + v); };
pon("site_url", `"${APP}"`); pon("additional_redirect_urls", `["${APP}", "http://localhost:${PUERTO}/**"]`); pon("email_sent", "1000"); pon("token_refresh", "1000"); pon("sign_in_sign_ups", "1000"); pon("token_verifications", "1000"); pon("max_frequency", '"1s"'); pon("minimum_password_length", "10"); // más que los 6 que mira la app: así la clave corta llega al servidor y la rechaza él
fs.writeFileSync(cfgF, cfg);
fs.mkdirSync(SB + "/supabase/migrations", { recursive: true });
for (const f of fs.readdirSync("supabase/migrations")) if (!/^(0011|0030|0034)_/.test(f)) { const s = fs.readFileSync("supabase/migrations/" + f, "utf8"); if (s.includes(NUBE)) { di("migración con la dirección real: " + f); process.exit(5); } fs.writeFileSync(SB + "/supabase/migrations/" + f, s); }
const SBX = `cd ${SB} && ${T}/bin/supabase`, t0 = Date.now();
sh(`${SBX} start -x studio,imgproxy,edge-runtime,logflare,vector,realtime,storage-api,postgres-meta,supavisor > ${T}/start.txt 2>&1 || { grep -v -iE 'key|secret|token' ${T}/start.txt | tail -40; exit 1; }`);
di(`servidor local arriba en ${Math.round((Date.now() - t0) / 1000)} s: ` + sh("docker ps --format '{{.Image}}'").trim().split("\n").map((x) => x.split("/").pop()).join(", "));
const est = JSON.parse(sh(`${SBX} status -o json 2>/dev/null`).match(/\{[\s\S]*\}/)[0]), ANON = est.ANON_KEY || est.PUBLISHABLE_KEY; if (!ANON) { di("sin clave local; hay " + Object.keys(est).join(",")); process.exit(6); }
const db = sh("docker ps --format '{{.Names}}'").split("\n").find((x) => /_db_/.test(x));
const sql = (q) => { const r = spawnSync("docker", ["exec", "-i", db, "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-v", "ON_ERROR_STOP=1", "-c", q], { encoding: "utf8" }); if (r.status !== 0) throw Error("sql: " + r.stderr.slice(0, 300)); return r.stdout.trim(); };

/* 3. Proxy de la nube (https, certificado de usar y tirar) y la web, que sirve una versión u otra. */
sh(`openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=${NUBE} -keyout ${T}/k.pem -out ${T}/c.pem 2>/dev/null`);
const visto = [], guardados = []; let nubeViva = true, lenta = 0;
const prox = https.createServer({ key: fs.readFileSync(T + "/k.pem"), cert: fs.readFileSync(T + "/c.pem") }, (q, r) => {
  if (!nubeViva) return q.destroy();
  if (lenta && q.method === "GET" && q.url.startsWith("/auth/v1/user")) { const ms = lenta; return setTimeout(() => pasa(q, r), ms); } pasa(q, r);
}); const pasa = (q, r) => {
  const h = { ...q.headers, host: "127.0.0.1:54321" }; if (h.apikey === CLAVE_APP) h.apikey = ANON; if (h.authorization === "Bearer " + CLAVE_APP) h.authorization = "Bearer " + ANON;
  const s = http.request(API + q.url.replace(CLAVE_APP, ANON), { method: q.method, headers: h }, (x) => { if (q.method !== "OPTIONS") visto.push(`${q.method} ${q.url.split("?")[0]}${/grant_type=(\w+)/.test(q.url) ? " " + RegExp.$1 : ""} ${x.statusCode}`); if (q.method === "PUT" && q.url.startsWith("/auth/v1/user")) guardados.push([x.statusCode, x.headers["x-sb-error-code"] || "", q.headers["x-client-info"] || ""]); r.writeHead(x.statusCode, x.headers); x.pipe(r); });
  s.on("error", () => { r.writeHead(502); r.end(); }); q.pipe(s);
}; prox.on("upgrade", (_q, s) => s.destroy()); prox.listen(8443, "127.0.0.1");
let sirve = "330", webViva = true, webCorta = null, dura = 600; const dadas = []; // qué página se sirvió durante el corte
const TIPO = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", json: "application/json; charset=utf-8", css: "text/css", webp: "image/webp", png: "image/png", svg: "image/svg+xml", woff2: "font/woff2", mp4: "video/mp4", jpg: "image/jpeg", wasm: "application/wasm" };
const web = (fija) => http.createServer((q, r) => { const sv = fija || sirve;
  const p = decodeURIComponent(new URL(q.url, APP).pathname); if (!webViva || (webCorta && webCorta(p))) return q.destroy();
  let f = p.startsWith("/Aely/") ? path.resolve(PAG[sv], p.slice(6) || "index.html") : null;
  if (!f || !f.startsWith(PAG[sv]) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end("404"); }
  const b = fs.readFileSync(f), et = '"' + createHash("md5").update(b).digest("hex") + '"', cab = { "content-type": TIPO[path.extname(f).slice(1)] || "application/octet-stream", etag: et, "cache-control": "max-age=" + dura }; // 600, como GitHub Pages
  if (webCorta) dadas.push(`${sv}:${p}:${q.headers["if-none-match"] === et ? 304 : 200}`);
  if (q.headers["if-none-match"] === et) { r.writeHead(304, cab); return r.end(); } r.writeHead(200, cab); r.end(b);
}); web().listen(PUERTO, "localhost"); web("330").listen(4401, "localhost"); web("343").listen(4402, "localhost");

/* 4. La app, a mano de persona. */
const UNO = "uno@example.test", DOS = "dos@example.test", TRES = "tres@example.test", VIEJA = "una-clave-inventada-larga", NUEVA = "otra-clave-inventada-larga";
const nav = await chromium.launch({ args: [`--host-resolver-rules=MAP ${NUBE} 127.0.0.1:8443, MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1`] });
const movil = async (locale = "es-ES") => { const c = await nav.newContext({ viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true, locale, timezoneId: "Europe/Madrid", ignoreHTTPSErrors: true }); c.setDefaultTimeout(20000); return c; };
const lista = (p) => p.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 60000 });
const abre = async (c, u = APP) => { const p = await c.newPage(); await p.goto(u); await lista(p); return p; };
const nueva = (p) => p.getByText("Nueva contraseña", { exact: true }), roto = (p) => p.getByText("Este enlace no ha funcionado", { exact: true }), aviso = (p, t) => expect(p.locator(".toast")).toContainText(t, { timeout: 15000 });
const sesion = (p) => p.evaluate(() => { const k = Object.keys(localStorage).find((x) => /auth-token$/.test(x)); try { return k ? JSON.parse(localStorage.getItem(k)).user.email : null; } catch { return "?"; } });
const dinero = (p) => p.evaluate(() => (JSON.parse(localStorage.getItem("micartera_v3") || "{}").accounts || []).map((a) => a.ent + ":" + a.value).join(","));
const version = (p) => p.evaluate(() => CONFIG.APP_VERSION);
const enNube = (m) => sql(`select coalesce((select string_agg((a->>'ent')||':'||(a->>'value'),',') from public.app_state s, jsonb_array_elements(s.data->'accounts') a where s.user_id=u.id),'') from auth.users u where email='${m}'`);
const avisos = async (p) => { for (let i = 0; i < 3; i++) await p.getByRole("button", { name: "Entendido" }).first().click({ timeout: 1200 }).catch(() => {}); };
const hola = async (p) => { await p.locator(".v4-ob-skip").click({ timeout: 5000 }).catch(() => {}); await p.locator(".tour-btns button").first().click({ timeout: 6000 }).catch(() => {}); await expect(p.locator(".tour-wrap")).toHaveCount(0); await avisos(p); };
const perfil = async (p) => { await avisos(p); await p.locator('.botnav-tab[data-tour="inicio"]').click(); await p.locator(".page-scroll-host .v4-avatar").first().click(); };
async function alta(p, m) {
  await p.locator(".v4-ob-link").nth(1).click(); await p.locator('input[type="email"]').fill(m); await p.locator('input[type="password"]').fill(VIEJA);
  await p.getByTestId("auth-accept").locator("input").check(); await p.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(p.getByTestId("auth-title")).toHaveCount(0); await hola(p);
}
async function efectivo(p, n) {
  await p.locator('.botnav-tab[data-tour="cartera"]').click(); const r = p.locator(".page-scroll-host");
  await r.getByTestId("cartera-mas").click(); await r.getByRole("button", { name: "+ Efectivo" }).click(); await p.locator(".tabsheet input").last().fill(String(n)); await p.locator(".tabsheet button").last().click();
}
async function salir(p) {
  await perfil(p); await p.getByRole("button", { name: /Ajustes/ }).first().click(); const c = p.locator("button.set-row:visible", { hasText: "Tu cuenta" }).last();
  if (!await c.evaluate((b) => b.nextElementSibling.classList.contains("open"))) await c.click();
  await p.locator("button:visible", { hasText: "Cerrar sesión" }).last().click(); await p.locator(".tabsheet button", { hasText: "Cerrar sesión" }).click();
  await expect.poll(() => sesion(p), { timeout: 15000 }).toBe(null); await p.waitForTimeout(1500);
}
async function hojaEntrar(p) { const b = p.locator(".v4-ob-link"); if (await b.count()) await b.nth(0).click(); else { await perfil(p); await p.locator('[data-act="perfil-entrar"]').click(); } }
async function prueba(p, m, clave) { await p.locator('input[type="email"]').fill(m); await p.locator('input[type="password"]').fill(clave); await p.locator('input[type="password"] ~ button').first().click(); }
async function pideEnlace(p, m) { // lo pide la app y se lee del buzón local
  const antes = (await (await fetch(BUZON + "/api/v1/messages")).json()).messages.length;
  await hojaEntrar(p); await p.getByRole("button", { name: "¿Olvidaste tu contraseña?" }).click(); await p.locator('input[type="email"]').fill(m); await p.getByRole("button", { name: "Enviar email de recuperación" }).click();
  await aviso(p, "te hemos enviado un enlace"); return correo(m, antes);
}
async function correo(m, antes) {
  let ms = []; for (let i = 0; i < 30; i++) { ms = (await (await fetch(BUZON + "/api/v1/messages")).json()).messages; if (ms.length > antes) break; await new Promise((r) => setTimeout(r, 500)); }
  const x = ms.find((y) => y.To.some((z) => z.Address === m)); if (!x || ms.length <= antes) throw Error("no llega el correo local");
  const e = /https?:\/\/[^"\s<>]*\/auth\/v1\/verify[^"\s<>]*/.exec((await (await fetch(BUZON + "/api/v1/message/" + x.ID)).json()).HTML)[0].replace(/&amp;/g, "&");
  if (new URL(e).hostname !== "127.0.0.1" || !/type=recovery/.test(e)) throw Error("el enlace no es del servidor local o no es de recuperar"); return e;
}
const limpia = async (p) => expect(p.url()).not.toMatch(/token|error|code=/);
let mal = 0, ult = null;
const PARTE = process.env.SPEC || "", VA2 = /^(MEDIDA|dos aparatos|cancelar|CONTROL)/; let hechos = 0;
async function caso(n, f) { if (PARTE > "2" ? !/^MEDIDA/.test(n) : PARTE && (PARTE === "2") !== VA2.test(n)) { di(`--  ${n}: va en la otra máquina`); return; } hechos++; ult = null; const i = visto.length, t = Date.now(); try { const x = await f(); di(`OK  ${n} (${Math.round((Date.now() - t) / 1000)} s)${x ? " · " + x : ""}`); } catch (e) { mal++; di(`NO  ${n}: ${String(e && e.message).replace(/\u001b\[\d+m/g, "").slice(0, 700)}`); if (ult) await ult.screenshot({ path: path.join(SAL, "no-" + n.replace(/\W+/g, "-").slice(0, 50) + ".png") }).catch(() => {}); } const v = visto.slice(i).filter((x) => x.includes("/auth/")); di("      servidor: " + [...new Set(v)].join(" | ").slice(0, 500)); }

const crudas = async (p) => [...new Set((await p.locator("body").innerText()).match(/\b[a-z][a-z0-9]{0,4}_[a-z][a-z0-9_]+\b/g) || [])];
const recorre = async (p, nom) => { // claves sin traducir en cada pantalla de la nueva
  const r = {}; await avisos(p); await p.evaluate(() => { const s = new CSSStyleSheet(); s.replaceSync(".update-pill{pointer-events:none!important}"); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; }); const mira = async (k) => { await p.waitForTimeout(900); const c = await crudas(p); if (c.length) { r[k] = c; if (nom) await p.screenshot({ path: path.join(SAL, `crudas-${nom}-${k}.png`) }); } };
  for (const k of ["inicio", "gastos", "plan", "cartera"]) { await p.locator(`.botnav-tab[data-tour="${k}"]`).click(); await mira(k); if (k === "gastos") { await gastosSeccion(p, "subs"); await mira("subs"); await gastosSeccion(p, "movs"); } }
  await p.locator('.botnav-tab[data-tour="inicio"]').click(); return r;
};
const conGasto = (m) => sql(`insert into public.expenses (user_id, fecha, importe, comercio, cat, source) select id, now() - interval '2 hours', 5, 'Tienda inventada', 'otros', 'manual' from auth.users where email='${m}'`);
const U = {}; // lo que un caso deja al siguiente
await caso("330: cuenta nueva y 80 € en efectivo, guardados en el servidor", async () => {
  U.casa = await movil(); const p = U.p = ult = await abre(U.casa); expect(await version(p)).toBe("4.26.330");
  await alta(p, UNO); conGasto(UNO); await efectivo(p, 80); await expect.poll(() => enNube(UNO), { timeout: 20000 }).toBe("efectivo:80");
  await expect.poll(() => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active); }), { timeout: 60000 }).toBe(true);
  await p.waitForTimeout(4000); await p.reload(); await lista(p); expect(await sesion(p)).toBe(UNO);
  U.sesion = sql(`select string_agg(s.id::text,',') from auth.sessions s join auth.users u on u.id=s.user_id where email='${UNO}'`); return "sesiones en el servidor: " + U.sesion.split(",").length;
});
const sigue = async (p, v) => { expect(await version(p), "versión").toBe(v); expect(await sesion(p), "sesión").toBe(UNO); expect(await dinero(p), "dinero").toBe("efectivo:80"); await expect(nueva(p)).toHaveCount(0); await expect(roto(p)).toHaveCount(0); await expect(p.locator(".v4-ob-skip")).toHaveCount(0); };
async function moviles330(m) { // otro móvil con la 330 y la cuenta abierta
  sirve = "330"; const c = await movil(), p = ult = await abre(c); expect(await version(p)).toBe("4.26.330"); await hojaEntrar(p); await prueba(p, m, VIEJA); await expect.poll(() => sesion(p), { timeout: 15000 }).toBe(m);
  await hola(p); await expect.poll(() => dinero(p), { timeout: 20000 }).toBe("efectivo:80"); await p.waitForTimeout(5000); await p.reload(); await lista(p); await p.waitForTimeout(2000); return [c, p];
}
const esperando = (p) => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.waiting); });
await caso("330 a 343 con red, tocando Actualizar: sesión y dinero siguen", async () => {
  const p = ult = U.p; sirve = "343"; await p.reload(); await lista(p); await expect.poll(() => esperando(p), { timeout: 60000 }).toBe(true);
  await p.evaluate(() => window.__mcApplyUpdate()); await p.waitForTimeout(3000); await lista(p); await p.waitForTimeout(3000); const v = await version(p); if (v !== VN) { await p.reload(); await lista(p); }
  await sigue(p, VN); await p.waitForTimeout(6000); await sigue(p, VN); expect(enNube(UNO)).toBe("efectivo:80");
  expect(sql(`select string_agg(s.id::text,',') from auth.sessions s join auth.users u on u.id=s.user_id where email='${UNO}'`), "la misma sesión del servidor").toBe(U.sesion); expect(await recorre(p, "actualizar"), "claves crudas").toEqual({}); return v === VN ? "" : "hizo falta una recarga más";
});
await caso("330 a 343 con red, sin tocar nada: entra sola al reabrir", async () => {
  const [c, p] = await moviles330(UNO); sirve = "343"; await p.reload(); await lista(p); await expect.poll(() => esperando(p), { timeout: 60000 }).toBe(true); await p.close();
  let n = 0, q; do { q = ult = await abre(c); n++; if (await version(q) === VN) break; await q.waitForTimeout(4000); await q.close(); } while (n < 4);
  await sigue(q, VN); expect(await recorre(q, "sola"), "claves crudas").toEqual({}); await q.waitForTimeout(6000); await sigue(q, VN); await c.close(); return "a la apertura " + n;
});
await caso("330 a 343, y reabrir SIN red: abre la 343 con sesión y dinero; vuelve la red y sigue", async () => {
  const [c, p] = await moviles330(UNO); sirve = "343"; await p.reload(); await lista(p); await expect.poll(() => esperando(p), { timeout: 60000 }).toBe(true); await p.waitForTimeout(2000); await p.close();
  webViva = nubeViva = false; await c.setOffline(true);
  try { const q = ult = await abre(c); await sigue(q, VN); await q.waitForTimeout(6000); await sigue(q, VN);
    await q.evaluate(() => { const k = Object.keys(localStorage).find((x) => /auth-token$/.test(x)), s = JSON.parse(localStorage.getItem(k)); s.expires_at = 1; localStorage.setItem(k, JSON.stringify(s)); }); await q.reload(); await lista(q); await q.waitForTimeout(3000); await sigue(q, VN);
    webViva = nubeViva = true; await c.setOffline(false); await q.reload(); await lista(q); await q.waitForTimeout(8000); await sigue(q, VN); expect(enNube(UNO)).toBe("efectivo:80");
  } finally { webViva = nubeViva = true; await c.setOffline(false); await c.close(); } return "también con el pase caducado sin red";
});
await caso("330 a 343 y la red se cae a media bajada: al reabrir sin red abre entera", async () => {
  const [c, p] = await moviles330(UNO); sirve = "343"; let q2 = 0; webCorta = (x) => !/\/(index\.html|sw\.js)?$/.test(x) && ++q2 > 3; await p.reload(); await lista(p); await p.waitForTimeout(8000); await p.close();
  webViva = nubeViva = false; await c.setOffline(true);
  try { const q = ult = await abre(c), v = await version(q); await sigue(q, v); await q.locator('.botnav-tab[data-tour="cartera"]').click(); await q.waitForTimeout(1500); await sigue(q, v); const k = v === VN ? await recorre(q, "media") : {}; return `abre la ${v}; claves crudas: ${JSON.stringify(k)}`; }
  finally { webCorta = null; webViva = nubeViva = true; await c.setOffline(false); await c.close(); }
});
sirve = "343";
await caso("343: enlace bueno pide la contraseña nueva; corta no vale; se guarda", async () => {
  U.limpio = await movil(); const p = U.q = ult = await abre(U.limpio); U.enlace = await pideEnlace(p, UNO);
  await p.goto(U.enlace); await lista(p); await expect(nueva(p)).toBeVisible(); await expect(p.getByTestId("auth-nueva")).toContainText(UNO); await limpia(p); await p.screenshot({ path: path.join(SAL, "nueva.png") });
  const clave = p.locator('input[autocomplete="new-password"]'), guardar = p.getByRole("button", { name: "Guardar contraseña" }), hash = () => sql(`select md5(encrypted_password) from auth.users where email='${UNO}'`), h0 = hash();
  await clave.fill("abc"); await guardar.click(); await aviso(p, "Mínimo 6 caracteres"); expect(hash()).toBe(h0); await expect(nueva(p)).toBeVisible(); expect(guardados.length, "esa la para la app").toBe(0);
  await p.waitForTimeout(4500); await clave.fill("corta123"); await guardar.click(); await expect.poll(() => guardados.length, { timeout: 15000 }).toBe(1); expect(guardados[0][0], "la rechaza el servidor").toBe(422);
  await aviso(p, "✕"); const corta = (await p.locator(".toast").last().innerText()).trim(); await p.screenshot({ path: path.join(SAL, "corta-servidor.png") }); expect(hash()).toBe(h0); await expect(nueva(p)).toBeVisible(); await expect(guardar).toBeEnabled(); await p.waitForTimeout(4500);
  await clave.fill(VIEJA); await guardar.click(); await aviso(p, "Esa ya era tu contraseña"); expect(hash()).toBe(h0);
  await clave.fill(NUEVA); await guardar.click(); await aviso(p, "Contraseña actualizada"); await expect(nueva(p)).toHaveCount(0); expect(hash()).not.toBe(h0);
  await p.reload(); await lista(p); await p.waitForTimeout(3000); await expect(nueva(p)).toHaveCount(0); 
  expect(guardados.map((x) => x[0])).toEqual([422, 422, 200]); return `corta, rechazada por el servidor (${guardados[0][1]}): la app dice «${corta}»; repetida (${guardados[1][1]}): lo dice; guardada 200 con ${guardados[2][2]}`;
});
await caso("salir; la vieja ya no entra; la nueva sí, con su dinero", async () => {
  const p = ult = U.q; await hola(p); await salir(p); await hojaEntrar(p); await prueba(p, UNO, VIEJA); await aviso(p, "Correo o contraseña incorrectos"); expect(await sesion(p)).toBe(null);
  await prueba(p, UNO, NUEVA); await expect.poll(() => sesion(p), { timeout: 15000 }).toBe(UNO); await expect.poll(() => dinero(p), { timeout: 20000 }).toBe("efectivo:80"); expect(enNube(UNO)).toBe("efectivo:80");
});
await caso("el mismo enlace, usado otra vez: lo dice y no entra", async () => {
  const c = await movil(), p = ult = await abre(c, U.enlace); await expect(roto(p)).toBeVisible(); await expect(nueva(p)).toHaveCount(0); expect(await sesion(p)).toBe(null); await limpia(p); await c.close();
});
await caso("enlace caducado: lo dice, y desde ahí se pide otro que sí vale", async () => {
  const c = await movil(), p = ult = await abre(c), e = await pideEnlace(p, UNO); sql(`update auth.users set recovery_sent_at=now()-interval '25 hours' where email='${UNO}'`);
  await p.goto(e); await lista(p); await expect(roto(p)).toBeVisible(); await expect(nueva(p)).toHaveCount(0); expect(await sesion(p)).toBe(null);
  const n = (await (await fetch(BUZON + "/api/v1/messages")).json()).messages.length; await p.locator('input[type="email"]').fill(UNO); await p.getByRole("button", { name: "Enviar email de recuperación" }).click();
  await p.goto(await correo(UNO, n)); await lista(p); await expect(nueva(p)).toBeVisible(); await p.getByTestId("auth-nueva").getByRole("button", { name: "Cancelar" }).click(); await aviso(p, "no ha cambiado"); await c.close();
});
await caso("con la sesión de otra cuenta abierta: manda la del enlace y nada se mezcla", async () => {
  const c = await movil(), p = ult = await abre(c); await alta(p, DOS); await efectivo(p, 25); await expect.poll(() => enNube(DOS), { timeout: 20000 }).toBe("efectivo:25");
  const c2 = await movil(), q = await abre(c2); await alta(q, TRES); await expect.poll(() => sesion(q), { timeout: 15000 }).toBe(TRES); await salir(q); const e = await pideEnlace(q, TRES); await c2.close();
  await p.goto(e); await lista(p); await expect(p.getByTestId("auth-nueva")).toContainText(TRES); const h = () => sql("select string_agg(md5(encrypted_password),',' order by email) from auth.users where email in ('dos@example.test','tres@example.test')").split(","), [d0, t0] = h();
  await p.locator('input[autocomplete="new-password"]').fill(NUEVA); await p.getByRole("button", { name: "Guardar contraseña" }).click(); await aviso(p, "Contraseña actualizada"); const [d1, t1] = h(); expect(d1, "la de DOS no cambia").toBe(d0); expect(t1, "la de TRES sí").not.toBe(t0);
  await p.waitForTimeout(6000); expect(await sesion(p)).toBe(TRES); expect(await dinero(p), "TRES no ve lo de DOS").toBe(""); expect(enNube(DOS)).toBe("efectivo:25"); expect(enNube(TRES)).toBe("");
  await p.reload(); await lista(p); await p.waitForTimeout(5000); expect(await dinero(p)).toBe(""); expect(enNube(DOS)).toBe("efectivo:25"); expect(enNube(TRES)).toBe(""); await c.close();
});
await caso("DATO: qué pasa en los otros móviles de la cuenta al cambiar la contraseña", async () => {
  const p = ult = U.p, v = [await sesion(p)]; const dura = (await p.evaluate(() => { const k = Object.keys(localStorage).find((x) => /auth-token$/.test(x)), s = JSON.parse(localStorage.getItem(k)); const d = s.expires_in; s.expires_at = 1; localStorage.setItem(k, JSON.stringify(s)); return d; }));
  await p.reload(); await lista(p); await p.waitForTimeout(8000); v.push(await sesion(p)); await p.screenshot({ path: path.join(SAL, "otro-movil.png") }); return `sesión antes: ${v[0] ? "sí" : "no"}; al renovar el pase (${dura} s): ${v[1] ? "sigue" : "se cierra"}; dinero en el móvil: ${await dinero(p) || "ninguno"}; en el servidor: ${enNube(UNO)}`;
});
await caso("DATO: el mismo enlace bueno con la 330", async () => {
  sirve = "343"; const c0 = await movil(), a = await abre(c0), e = await pideEnlace(a, UNO); await c0.close(); sirve = "330"; const c = await movil(), p = ult = await abre(c, e); await p.waitForTimeout(6000); const s = await nueva(p).count(); await c.close(); return s ? "también la pide aquí (depende de lo que tarde el servidor)" : "no la pide: sale la bienvenida";
});

/* 5. La 343 recién bajada con los idiomas de la 330 guardados: el SW de la 330, tal cual, y la red cortada entre la página y los idiomas. */
const gotrue = (ruta, cuerpo) => fetch(API + "/auth/v1/" + ruta, { method: "POST", headers: { apikey: ANON, "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
async function enlaceDe(m) { await new Promise((r) => setTimeout(r, 1500)); const n = (await (await fetch(BUZON + "/api/v1/messages")).json()).messages.length, r = await gotrue("recover?redirect_to=" + encodeURIComponent(APP), { email: m }); if (!r.ok) throw Error("recover " + r.status); return correo(m, n); }
const MALO = APP + "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired";
const viejos = (p) => p.evaluate(async () => { const d = []; for (const l of ["es", "en", "ca"]) { const r = await caches.match(new URL("i18n/" + l + ".json", location.href).href); d.push(!!r && !("au_roto_title" in await r.json())); } return d.every(Boolean); });
const gastosDe = (p) => p.evaluate(() => { const x = mcLoadRaw(mcStateKey()) || {}, d = expenseDeletedSet(x); return (x.expenses || []).filter((e) => !expenseIsTombstoned(e, d)).length; });
const NUEVA_P = PARTE === "4" ? "343sin" : "343", SALE = PARTE === "4" ? VN : "4.26.330"; // con la protección, la mezcla no corre: sale la 330 entera hasta que baje todo
for (const [l, loc] of [["es", "es-ES"], ["en", "en-GB"], ["ca", "ca-ES"]])
  await caso(`MEDIDA: 343 con los idiomas de la 330 (${l}), con la red de la web cortada justo tras la página; luego con red`, async () => {
    const M = `cinco-${l}@example.test`; await gotrue("signup", { email: M, password: VIEJA }); conGasto(M); dura = 5; sirve = "330"; const c = await movil(loc), a = ult = await abre(c); expect(await version(a)).toBe("4.26.330");
    await expect.poll(() => a.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active); }), { timeout: 60000 }).toBe(true); await hojaEntrar(a); await prueba(a, M, VIEJA); await expect.poll(() => sesion(a), { timeout: 15000 }).toBe(M); await a.locator(".v4-ob-skip").click({ timeout: 5000 }).catch(() => {}); await a.locator(".tour-btns button").first().click({ timeout: 6000 }).catch(() => {});
    await a.waitForTimeout(4000); await a.reload(); await lista(a); await a.waitForTimeout(9000); // más que lo que dura la página guardada (5 s): si no, el navegador repite la 330 y no hay corte
    try {
      sirve = NUEVA_P; webCorta = (y) => !/\/(index\.html)?$/.test(y); dadas.length = 0; await a.reload(); await lista(a); await a.waitForTimeout(3000); di(`      corte (${l}): servido ${JSON.stringify(dadas)}; página guardada: ${await a.evaluate(async () => { const r = await caches.match(location.origin + "/Aely/"), m = r && /APP_VERSION:\s*"([^"]+)"/.exec(await r.text()); return m ? m[1] : "ninguna"; })}`); await a.close();
      const p = ult = await abre(c); const v = await version(p), vj = await viejos(p); await p.locator(".wn-panel .btn-primary").click({ timeout: 6000 }).catch(() => {}); const k1 = await recorre(p, l); expect(await sesion(p)).toBe(M); expect(await gastosDe(p), "el gasto sigue").toBe(1); await p.close();
      const r0 = ult = await abre(c, MALO); await r0.waitForTimeout(1500); k1.enlaceRoto = await crudas(r0); await r0.screenshot({ path: path.join(SAL, "crudas-" + l + "-enlace.png") }); await r0.close();
      webCorta = null; const q = ult = await abre(c); await q.locator(".wn-panel .btn-primary").click({ timeout: 6000 }).catch(() => {}); const k2 = await recorre(q, l + "-red1"); await q.waitForTimeout(6000); await q.close();
      const s = ult = await abre(c); expect(await version(s)).toBe(VN); await s.locator(".wn-panel .btn-primary").click({ timeout: 6000 }).catch(() => {}); const k3 = await recorre(s, l + "-red2"); expect(await sesion(s)).toBe(M); expect(await gastosDe(s), "el gasto sigue en la nueva").toBe(1); expect(k3, "la segunda vez con red, ninguna").toEqual({});
      expect([v, vj], "tras el corte, sin red: versión que abre e idiomas viejos").toEqual([SALE, true]); for (const k of [k1, k2]) for (const x in k) if (!k[x].length) delete k[x]; expect(k1, "sin red, ninguna clave cruda").toEqual({}); expect(k2, "primera vez con red, ninguna").toEqual({});
      return `abre ${v}, idiomas viejos ${vj}; sin red: ${JSON.stringify(k1)}; 1ª con red: ${JSON.stringify(k2)}; 2ª: ninguna`;
    } finally { webCorta = null; dura = 600; await c.close(); }
  });

/* 5 bis. Una persona con dos aparatos, uno en la 330 y otro en la 343, en los dos sentidos. */
await caso("dos aparatos de la misma cuenta, 330 y 343: lo de cada uno llega al otro y nada se pierde", async () => {
  const S = "seis@example.test"; const de = (n) => `http://localhost:${n}/Aely/`; const ca = await movil(), a = ult = await abre(ca, de(4401)); expect(await version(a)).toBe("4.26.330"); await alta(a, S); await efectivo(a, 60); await expect.poll(() => enNube(S), { timeout: 20000 }).toBe("efectivo:60");
  const hoy = new Date(), en = Date.now(), datos = { budget: 777,
    fixed: [{ id: "movil", name: "Movil inventado", amount: 30, day: 28, category: "telefonia", ent: "efectivo" }],
    goals: [{ id: "meta", name: "Viaje inventado", target: 900, saved: 100 }], subsDentro: [{ id: "d1", nombre: "Tele inventada", recibo: "movil", en }, { id: "d2", fijo: "movil", tipo: "linea", en }, { id: "d3", nombre: "Musica inventada", recibo: "", va: { ref: "d1", r: "" }, en }], subsBaja: { "serie-inventada": en }, subsDismissed: ["otra-inventada"], shared: [] };
  sql(`update public.app_state set data = data || '${JSON.stringify(datos)}'::jsonb, updated_at = now() where user_id=(select id from auth.users where email='${S}')`);
  await a.reload(); await lista(a); await avisos(a);
  const CAMPOS = ["budget", "fixed", "goals", "subsDentro", "subsBaja", "subsDismissed"];
  const foto = (p) => p.evaluate((K) => { const s = mcLoadRaw(mcStateKey()) || {}, o = {}; for (const k of K) o[k] = s[k]; return o; }, CAMPOS), nube = () => { const d = JSON.parse(sql(`select data from public.app_state where user_id=(select id from auth.users where email='${S}')`)), o = {}; for (const k of CAMPOS) o[k] = d[k]; return o; };
  const gastos = (p) => p.evaluate(() => { const x = mcLoadRaw(mcStateKey()) || {}, d = expenseDeletedSet(x); return (x.expenses || []).filter((e) => !expenseIsTombstoned(e, d)).map((e) => e.amount + "@" + String(e.date).slice(0, 10)).sort().join(","); });
  const filas = () => sql(`select coalesce(string_agg(importe::float8::text,',' order by importe),'') from public.expenses where user_id=(select id from auth.users where email='${S}')`);
  await expect.poll(async () => (await foto(a)).budget, { timeout: 20000 }).toBe(777); const base = nube(); expect(base.subsDentro.length).toBe(3);
  const cb = await movil(), b = ult = await abre(cb, de(4402)); expect(await version(b)).toBe(VN); await hojaEntrar(b); await prueba(b, S, VIEJA); await expect.poll(() => sesion(b), { timeout: 15000 }).toBe(S); await hola(b); await expect.poll(() => dinero(b), { timeout: 20000 }).toBe("efectivo:60"); expect(await foto(b), "la 343 baja todo").toEqual(base);
  const pon = async (p, n) => { ult = p; await avisos(p); await p.locator('.botnav-tab[data-tour="inicio"]').click(); await p.locator(".botnav-fab").click(); for (const k of String(n)) await p.locator('.v4-exp-sheet .v4-keys button[aria-label="' + k + '"]').click(); await p.locator(".v4-exp-sheet button").last().click(); await expect(p.locator(".v4-exp-sheet")).toHaveCount(0); };
  const ver = async (p, v) => { ult = p; await p.reload(); await lista(p); expect(await version(p)).toBe(v); await avisos(p); };
  await pon(a, 12); await expect.poll(filas, { timeout: 20000 }).toBe("12"); await ver(b, VN); await expect.poll(() => gastos(b), { timeout: 25000 }).toMatch(/^12@/);
  await pon(b, 34); await expect.poll(filas, { timeout: 20000 }).toBe("12,34"); await ver(a, "4.26.330"); await expect.poll(() => gastos(a), { timeout: 25000 }).toMatch(/^12@.*,34@/);
  // la 343 corrige el importe de 34 a 56 y la 330 lo ve corregido, una sola vez
  ult = b; await avisos(b); await b.locator('.botnav-tab[data-tour="gastos"]').click(); await b.waitForTimeout(800); await b.locator(".page-scroll-host .gx-root").getByTestId("gastos-filtros").click(); await b.locator('.v4-gastos-filter-sheet [data-fil="_todos"]').click(); await b.locator(".v4-sheet-back").click({ position: { x: 5, y: 5 } }); await b.locator(".v4-sheet-back").waitFor({ state: "detached" }); await b.locator(".page-scroll-host .gx-root button.v4-mov").filter({ hasText: "34" }).first().click(); const h = b.locator(".v4-exp-sheet"); await h.locator(".v4-ficha-amount").click(); for (let n = 0; n < 5; n++) await h.locator(".v4-keys button").nth(11).click(); await padTeclea(h, "56"); await b.waitForTimeout(400); await h.locator(".v4-ficha-done").click(); await expect(h).toHaveCount(0);
  await expect.poll(filas, { timeout: 25000 }).toBe("12,56"); await ver(a, "4.26.330"); await a.waitForTimeout(6000); const ga = await gastos(a);
  // cada uno cambia el saldo y el límite que ve el otro; lo que la 330 no conoce sigue ahí
  const saldo = async (p, n) => { ult = p; await avisos(p); await p.locator('.botnav-tab[data-tour="cartera"]').click(); await p.locator(".page-scroll-host [data-account-id]").first().click(); const f = p.locator(".v4-sheet"); await f.getByRole("button", { name: /Corregir saldo/i }).click(); for (const k of String(n)) await f.locator('.v4-keys button').filter({ hasText: new RegExp("^" + k + "$") }).click(); await p.locator(".v4-sheet-back").click({ position: { x: 10, y: 10 } }); await expect(f).toHaveCount(0); };
  await saldo(a, 81); await expect.poll(() => enNube(S), { timeout: 25000 }).toBe("efectivo:81"); expect(nube(), "la 330 sube lo que no conoce").toEqual(base); await ver(b, VN); await expect.poll(() => dinero(b), { timeout: 25000 }).toBe("efectivo:81"); expect(await foto(b)).toEqual(base);
  await saldo(b, 92); await expect.poll(() => enNube(S), { timeout: 25000 }).toBe("efectivo:92"); await ver(a, "4.26.330"); await expect.poll(() => dinero(a), { timeout: 25000 }).toBe("efectivo:92"); expect(await foto(a)).toEqual(base); expect(nube()).toEqual(base);
  // la 330 sin red apunta 7 y al volver llega a la 343
  nubeViva = false; await pon(a, 7); await a.waitForTimeout(3000); nubeViva = true; await ver(a, "4.26.330"); await expect.poll(filas, { timeout: 30000 }).toBe("7,12,56"); await ver(b, VN); await expect.poll(async () => (await gastos(b)).split(",").length, { timeout: 25000 }).toBe(3);
  await a.waitForTimeout(5000); const A = await gastos(a), B = await gastos(b); await a.screenshot({ path: path.join(SAL, "dos-330.png") }); await b.screenshot({ path: path.join(SAL, "dos-343.png") }); expect(A, "las dos con los mismos gastos").toBe(B); expect(filas()).toBe("7,12,56"); await ca.close(); await cb.close(); return `corregido en la 330: ${ga}; al final las dos: ${A}`;
});

/* 6. 343 → vuelta atrás → 343. */
const CUATRO = "cuatro@example.test", marca = (p) => p.evaluate(() => localStorage.getItem("mc_recupera")), claves = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k !== "mc_recupera").sort());
let suya = VIEJA;
async function cambia(c, p, v, num) { sirve = v; await p.reload(); await lista(p); await expect.poll(() => esperando(p), { timeout: 60000 }).toBe(true); await p.close(); for (let n = 0; n < 4; n++) { const q = ult = await abre(c); if (await version(q) === num) return q; await q.waitForTimeout(4000); await q.close(); } throw Error("no llega la " + num); }
const suyo = async (p, donde) => { expect(await sesion(p), "sesión " + donde).toBe(CUATRO); expect(await dinero(p), "dinero " + donde).toBe("efectivo:40"); expect(enNube(CUATRO), "servidor " + donde).toBe("efectivo:40"); };
async function cancela(primero) { // un móvil con la 343 y la cuenta dentro abre el enlace y no pone la contraseña
  sirve = "343"; const c = await movil(), p = ult = await abre(c); expect(await version(p)).toBe(VN);
  if (primero) { await alta(p, CUATRO); await efectivo(p, 40); await expect.poll(() => enNube(CUATRO), { timeout: 20000 }).toBe("efectivo:40"); } else { await hojaEntrar(p); await prueba(p, CUATRO, suya); await expect.poll(() => sesion(p), { timeout: 15000 }).toBe(CUATRO); await hola(p); await expect.poll(() => dinero(p), { timeout: 20000 }).toBe("efectivo:40"); }
  await expect.poll(() => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active); }), { timeout: 60000 }).toBe(true); await p.waitForTimeout(3000);
  const e = await enlaceDe(CUATRO); await p.goto("about:blank"); await p.goto(e); await lista(p); await expect(nueva(p)).toBeVisible();
  const no = async () => { await p.getByTestId("auth-nueva").getByRole("button", { name: "Cancelar" }).click(); await aviso(p, "no ha cambiado"); await expect(nueva(p)).toHaveCount(0); };
  await no(); await p.reload(); await lista(p); await expect(nueva(p), "al recargar en la 343 se vuelve a pedir").toBeVisible(); await no(); expect(await marca(p)).not.toBe(null); await suyo(p, "en la 343"); return [c, p];
}
async function poneDesdeLa330(p) { // con el servidor lento, la de antes sí enseña la hoja
  const e = await enlaceDe(CUATRO), otra = "clave-inventada-" + Date.now(); lenta = 4000; try { await p.goto("about:blank"); await p.goto(e); await lista(p); await expect(nueva(p)).toBeVisible({ timeout: 20000 }); } finally { lenta = 0; }
  await p.locator('input[type="password"]').fill(otra); await p.getByRole("button", { name: "Guardar contraseña" }).click(); await aviso(p, "Contraseña actualizada"); suya = otra; await p.waitForTimeout(2000);
}
const nadaPide = async (p) => { await p.waitForTimeout(5000); await expect(nueva(p)).toHaveCount(0); await expect(roto(p)).toHaveCount(0); expect(await marca(p)).toBe(null); };
await caso("cancelar en la 343 → vuelta atrás → contraseña nueva → 343: no pide nada", async () => {
  let [c, p] = await cancela(true); const antes = await claves(p); p = await cambia(c, p, "atras", VA); expect(await marca(p), "la marca se borra al arrancar").toBe(null); await suyo(p, "en la vuelta atrás"); const hay = await claves(p); expect(antes.filter((k) => !hay.includes(k)), "no se pierde ninguna otra clave").toEqual([]);
  await poneDesdeLa330(p); p = await cambia(c, p, "343", VN); await nadaPide(p); await suyo(p, "otra vez en la 343"); await c.close();
});
await caso("cancelar en la 343 → vuelta atrás → salir y entrada normal → 343: no pide nada", async () => {
  let [c, p] = await cancela(false); p = await cambia(c, p, "atras", VA); expect(await marca(p)).toBe(null); await suyo(p, "en la vuelta atrás");
  await salir(p); await hojaEntrar(p); await prueba(p, CUATRO, suya); await expect.poll(() => sesion(p), { timeout: 15000 }).toBe(CUATRO); await expect.poll(() => dinero(p), { timeout: 20000 }).toBe("efectivo:40"); await p.waitForTimeout(3000);
  p = await cambia(c, p, "343", VN); await nadaPide(p); await suyo(p, "otra vez en la 343"); await c.close();
});
await caso("CONTROL: con la 330 sin la limpieza, la 343 la vuelve a pedir ya cambiada", async () => {
  let [c, p] = await cancela(false); p = await cambia(c, p, "330", "4.26.330"); expect(await marca(p), "la 330 no la borra").not.toBe(null); await poneDesdeLa330(p); p = await cambia(c, p, "343", VN); await expect(nueva(p)).toBeVisible({ timeout: 15000 }); await c.close(); return "así fallaba: la prueba distingue";
});
di(`peticiones al servidor local: ${visto.length}; con error 5xx: ${visto.filter((x) => / 5\d\d$/.test(x)).length}; tablas con error 4xx: ${[...new Set(visto.filter((x) => x.includes("/rest/") && / 4\d\d$/.test(x)))].join(" | ") || "ninguna"}`);
di(`CUENTAS parte ${PARTE || "entera"}, casos ${hechos}, rojos ${mal}`); await nav.close(); process.exit(mal ? 1 : 0);
