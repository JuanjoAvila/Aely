/* Servidor de cuentas de Supabase DE VERDAD, levantado aquí con Docker y su CLI, sin claves ni enlace al proyecto real.
   La app es la misma página que se publicaría (minificada y sellada), la 330 y la 336. Su dirección de la nube se manda a un
   proxy de esta máquina, que cambia la clave pública por la del servidor local. Cuentas y contraseñas inventadas. */
import fs from "node:fs"; import path from "node:path"; import http from "node:http"; import https from "node:https"; import { spawnSync } from "node:child_process"; import { createHash } from "node:crypto";
import { chromium, expect } from "@playwright/test"; import RECETA from "./atras-receta.mjs";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, RAIZ = process.cwd(); fs.mkdirSync(SAL, { recursive: true });
const L = [], di = (l) => { console.log(l); L.push(l); fs.writeFileSync(path.join(SAL, "salida.txt"), L.join("\n") + "\n"); };
const sh = (c, o = {}) => { const r = spawnSync("bash", ["-c", c], { encoding: "utf8", maxBuffer: 1 << 28, ...o }); if (r.status !== 0 && !o.suave) { di("FALLA: " + c.slice(0, 120)); di((r.stdout + r.stderr).slice(-3000)); process.exit(3); } return r.stdout; };
const NUBE = /SUPABASE_URL: "https:\/\/([^"]+)"/.exec(fs.readFileSync("src/modules/00-core.js", "utf8"))[1], CLAVE_APP = /SUPABASE_ANON_KEY: "([^"]+)"/.exec(fs.readFileSync("src/modules/00-core.js", "utf8"))[1];
const PUERTO = 4400, APP = "http://localhost:" + PUERTO + "/Aely/", API = "http://127.0.0.1:54321", BUZON = "http://127.0.0.1:54324";
// Desde aquí ningún proceso de la máquina puede llegar al proyecto real.
sh(`echo "127.0.0.1 ${NUBE}" | sudo tee -a /etc/hosts >/dev/null; getent hosts ${NUBE} | grep -q '^127'`);

/* 1. Las dos páginas, como deploy.yml. La huella tiene que ser la del paquete ya mirado en el PC. */
const PAG = {};
for (const [n, sha, huella] of [["330", "ffed721008921b69897b0c7c2fe115302f948a81", "cd15a31455c1c6810845be9211148eda99c03aa5850c240fc321fe67ba213d21"], ["336", "HEAD", process.env.HUELLA_336 || "1b2ee4a8866130e1c3db2ae7583420199f7870c3137337aa35d5213ede597e48"]]) {
  const d = path.join(T, "p" + n);
  sh(`git clone -q --shared --no-checkout . ${d} && cd ${d} && git checkout -q $(git -C ${RAIZ} rev-parse ${sha}) && ln -s ${RAIZ}/node_modules node_modules && node scripts/build-app.mjs && node scripts/stamp-version.mjs && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs`);
  const h = createHash("sha256").update(fs.readFileSync(d + "/public/index.html")).digest("hex"); di(`pagina ${n}: ${h.slice(0, 12)} ${h === huella ? "la misma del paquete" : "DISTINTA del paquete"}`);
  if (h !== huella) process.exit(4); PAG[n] = d + "/public";
}

{ // la vuelta atrás, con la misma receta que se usaría: 330 con número nuevo y sin la marca de la 336
  const d = path.join(T, "patras"); fs.writeFileSync(path.join(T, "atras.py"), RECETA);
  sh(`git clone -q --shared --no-checkout . ${d} && cd ${d} && git checkout -q $(git -C ${RAIZ} rev-parse HEAD) && git restore --source=ffed721008921b69897b0c7c2fe115302f948a81 --staged --worktree -- . && python3 ${T}/atras.py 4.26.338 && ln -s ${RAIZ}/node_modules node_modules && node scripts/build-app.mjs && node scripts/stamp-version.mjs && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs`);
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
let sirve = "330", webViva = true, webCorta = null, dura = 600;
const TIPO = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", json: "application/json; charset=utf-8", css: "text/css", webp: "image/webp", png: "image/png", svg: "image/svg+xml", woff2: "font/woff2", mp4: "video/mp4", jpg: "image/jpeg", wasm: "application/wasm" };
http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, APP).pathname); if (!webViva || (webCorta && webCorta(p))) return q.destroy();
  let f = p.startsWith("/Aely/") ? path.resolve(PAG[sirve], p.slice(6) || "index.html") : null;
  if (!f || !f.startsWith(PAG[sirve]) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end("404"); }
  const b = fs.readFileSync(f), et = '"' + createHash("md5").update(b).digest("hex") + '"', cab = { "content-type": TIPO[path.extname(f).slice(1)] || "application/octet-stream", etag: et, "cache-control": "max-age=" + dura }; // 600, como GitHub Pages
  if (q.headers["if-none-match"] === et) { r.writeHead(304, cab); return r.end(); } r.writeHead(200, cab); r.end(b);
}).listen(PUERTO, "localhost");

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
async function caso(n, f) { ult = null; const i = visto.length, t = Date.now(); try { const x = await f(); di(`OK  ${n} (${Math.round((Date.now() - t) / 1000)} s)${x ? " · " + x : ""}`); } catch (e) { mal++; di(`NO  ${n}: ${String(e && e.message).replace(/\u001b\[\d+m/g, "").slice(0, 700)}`); if (ult) await ult.screenshot({ path: path.join(SAL, "no-" + n.replace(/\W+/g, "-").slice(0, 50) + ".png") }).catch(() => {}); } const v = visto.slice(i).filter((x) => x.includes("/auth/")); di("      servidor: " + [...new Set(v)].join(" | ").slice(0, 500)); }

const crudas = async (p) => [...new Set((await p.locator("body").innerText()).match(/\b[a-z][a-z0-9]{0,4}_[a-z][a-z0-9_]+\b/g) || [])];
const U = {}; // lo que un caso deja al siguiente
await caso("330: cuenta nueva y 80 € en efectivo, guardados en el servidor", async () => {
  U.casa = await movil(); const p = U.p = ult = await abre(U.casa); expect(await version(p)).toBe("4.26.330");
  await alta(p, UNO); await efectivo(p, 80); await expect.poll(() => enNube(UNO), { timeout: 20000 }).toBe("efectivo:80");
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
await caso("330 a 336 con red, tocando Actualizar: sesión y dinero siguen", async () => {
  const p = ult = U.p; sirve = "336"; await p.reload(); await lista(p); await expect.poll(() => esperando(p), { timeout: 60000 }).toBe(true);
  await p.evaluate(() => window.__mcApplyUpdate()); await p.waitForTimeout(3000); await lista(p); await p.waitForTimeout(3000); const v = await version(p); if (v !== "4.26.336") { await p.reload(); await lista(p); }
  await sigue(p, "4.26.336"); await p.waitForTimeout(6000); await sigue(p, "4.26.336"); expect(enNube(UNO)).toBe("efectivo:80");
  expect(sql(`select string_agg(s.id::text,',') from auth.sessions s join auth.users u on u.id=s.user_id where email='${UNO}'`), "la misma sesión del servidor").toBe(U.sesion); return v === "4.26.336" ? "" : "hizo falta una recarga más";
});
await caso("330 a 336 con red, sin tocar nada: entra sola al reabrir", async () => {
  const [c, p] = await moviles330(UNO); sirve = "336"; await p.reload(); await lista(p); await expect.poll(() => esperando(p), { timeout: 60000 }).toBe(true); await p.close();
  let n = 0, q; do { q = ult = await abre(c); n++; if (await version(q) === "4.26.336") break; await q.waitForTimeout(4000); await q.close(); } while (n < 4);
  await sigue(q, "4.26.336"); await q.waitForTimeout(6000); await sigue(q, "4.26.336"); await c.close(); return "a la apertura " + n;
});
await caso("330 a 336, y reabrir SIN red: abre la 336 con sesión y dinero; vuelve la red y sigue", async () => {
  const [c, p] = await moviles330(UNO); sirve = "336"; await p.reload(); await lista(p); await expect.poll(() => esperando(p), { timeout: 60000 }).toBe(true); await p.waitForTimeout(2000); await p.close();
  webViva = nubeViva = false; await c.setOffline(true);
  try { const q = ult = await abre(c); await sigue(q, "4.26.336"); await q.waitForTimeout(6000); await sigue(q, "4.26.336");
    await q.evaluate(() => { const k = Object.keys(localStorage).find((x) => /auth-token$/.test(x)), s = JSON.parse(localStorage.getItem(k)); s.expires_at = 1; localStorage.setItem(k, JSON.stringify(s)); }); await q.reload(); await lista(q); await q.waitForTimeout(3000); await sigue(q, "4.26.336");
    webViva = nubeViva = true; await c.setOffline(false); await q.reload(); await lista(q); await q.waitForTimeout(8000); await sigue(q, "4.26.336"); expect(enNube(UNO)).toBe("efectivo:80");
  } finally { webViva = nubeViva = true; await c.setOffline(false); await c.close(); } return "también con el pase caducado sin red";
});
await caso("330 a 336 y la red se cae a media bajada: al reabrir sin red abre entera", async () => {
  const [c, p] = await moviles330(UNO); sirve = "336"; let q2 = 0; webCorta = (x) => !/\/(index\.html|sw\.js)?$/.test(x) && ++q2 > 3; await p.reload(); await lista(p); await p.waitForTimeout(8000); await p.close();
  webViva = nubeViva = false; await c.setOffline(true);
  try { const q = ult = await abre(c), v = await version(q); await sigue(q, v); await q.locator('.botnav-tab[data-tour="cartera"]').click(); await q.waitForTimeout(1500); await sigue(q, v); return `abre la ${v}; claves crudas a la vista: ${(await crudas(q)).length}`; }
  finally { webCorta = null; webViva = nubeViva = true; await c.setOffline(false); await c.close(); }
});
sirve = "336";
await caso("336: enlace bueno pide la contraseña nueva; corta no vale; se guarda", async () => {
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
  sirve = "336"; const c0 = await movil(), a = await abre(c0), e = await pideEnlace(a, UNO); await c0.close(); sirve = "330"; const c = await movil(), p = ult = await abre(c, e); await p.waitForTimeout(6000); const s = await nueva(p).count(); await c.close(); return s ? "también la pide aquí (depende de lo que tarde el servidor)" : "no la pide: sale la bienvenida";
});

/* 5. La 336 recién bajada con los idiomas de la 330 guardados: el SW de la 330, tal cual, y la red cortada entre la página y los idiomas. */
const gotrue = (ruta, cuerpo) => fetch(API + "/auth/v1/" + ruta, { method: "POST", headers: { apikey: ANON, "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
async function enlaceDe(m) { await new Promise((r) => setTimeout(r, 1500)); const n = (await (await fetch(BUZON + "/api/v1/messages")).json()).messages.length, r = await gotrue("recover?redirect_to=" + encodeURIComponent(APP), { email: m }); if (!r.ok) throw Error("recover " + r.status); return correo(m, n); }
const MALO = APP + "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired";
const viejos = (p) => p.evaluate(async () => { const d = []; for (const l of ["es", "en", "ca"]) { const r = await caches.match(new URL("i18n/" + l + ".json", location.href).href); d.push(!!r && !("au_roto_title" in await r.json())); } return d.every(Boolean); });
for (const [l, loc, x] of [
  ["es", "es-ES", { titulo: "Recuperar contraseña", sub: "No ha salido bien. Prueba otra vez.", queda: "Nueva contraseña · Pendiente", repite: "Nueva contraseña · Posible repetido", no: "Cancelar", si: "Guardar contraseña", propio: "Este enlace no ha funcionado" }],
  ["en", "en-GB", { titulo: "Reset password", sub: "That didn't work. Try again.", queda: "New password · Pending", repite: "New password · Possible duplicate", no: "Cancel", si: "Save password", propio: "This link didn't work" }],
  ["ca", "ca-ES", { titulo: "Recupera la contrasenya", sub: "No ha sortit bé. Torna-ho a provar.", queda: "Nova contrasenya · Pendent", repite: "Nova contrasenya · Possible repetit", no: "Cancel·la", si: "Desa la contrasenya", propio: "Aquest enllaç no ha funcionat" }]])
  await caso(`336 con los idiomas de la 330 (${l}): enlace roto, repetida y cancelar, sin red de la web; luego con red`, async () => {
    const CINCO = `cinco-${l}@example.test`; await gotrue("signup", { email: CINCO, password: VIEJA }); // una por idioma: al entrar, la app toma el que guarda la cuenta
    dura = 5; /* los 10 min de caché de la web, en 5 s */ sirve = "330"; const c = await movil(loc), a = ult = await abre(c); expect(await version(a)).toBe("4.26.330");
    await expect.poll(() => a.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active); }), { timeout: 60000 }).toBe(true); await a.waitForTimeout(3000); await a.reload(); await lista(a); await a.waitForTimeout(2000);
    try {
      sirve = "336"; webCorta = (y) => !/\/(index\.html)?$/.test(y); await a.reload(); await lista(a); expect(await version(a), "abre aún la guardada").toBe("4.26.330"); await a.waitForTimeout(3000); await a.close();
      const p = ult = await abre(c, MALO); expect(await version(p)).toBe("4.26.336"); expect(await viejos(p), "idiomas de la 330").toBe(true);
      await expect(p.getByText(x.sub, { exact: true })).toBeVisible(); await expect(p.getByText(x.titulo, { exact: true })).toBeVisible(); expect(await crudas(p)).toEqual([]); await p.screenshot({ path: path.join(SAL, "antes-roto-" + l + ".png") }); await p.close();
      const q = ult = await abre(c, await enlaceDe(CINCO)), hoja = q.getByTestId("auth-nueva"); await expect(hoja).toBeVisible(); expect(await version(q)).toBe("4.26.336"); expect(await viejos(q)).toBe(true); expect(await crudas(q)).toEqual([]);
      expect(await q.evaluate(() => document.documentElement.lang), "idioma en pantalla").toBe(l); await q.locator('input[autocomplete="new-password"]').fill(VIEJA); await hoja.getByRole("button", { name: x.si }).click(); await aviso(q, x.repite); expect(await crudas(q)).toEqual([]); await q.screenshot({ path: path.join(SAL, "antes-repetida-" + l + ".png") });
      await q.waitForTimeout(4500); await hoja.getByRole("button", { name: x.no }).click(); await aviso(q, x.queda); expect(await crudas(q)).toEqual([]); await q.screenshot({ path: path.join(SAL, "antes-cancelar-" + l + ".png") }); expect(await viejos(q)).toBe(true); await q.evaluate(() => { for (const k of Object.keys(localStorage)) if (/auth-token$|mc_recupera/.test(k)) localStorage.removeItem(k); }); await q.close();
      webCorta = null; const r = ult = await abre(c, MALO); expect(await version(r)).toBe("4.26.336"); await expect(r.getByText(x.sub, { exact: true }), "con red, la primera vez").toBeVisible(); expect(await crudas(r)).toEqual([]); await r.waitForTimeout(6000); await r.close();
      const s = ult = await abre(c, MALO); await expect(s.getByText(x.propio, { exact: true }), "y a la siguiente, el suyo").toBeVisible(); expect(await crudas(s)).toEqual([]);
    } catch (e) { if (ult && !ult.isClosed()) await ult.screenshot({ path: path.join(SAL, "FALLA-" + l + ".png") }).catch(() => {}); throw e; } finally { webCorta = null; dura = 600; await c.close(); }
  });

/* 6. 336 → vuelta atrás → 336. */
const CUATRO = "cuatro@example.test", marca = (p) => p.evaluate(() => localStorage.getItem("mc_recupera")), claves = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k !== "mc_recupera").sort());
let suya = VIEJA;
async function cambia(c, p, v, num) { sirve = v; await p.reload(); await lista(p); await expect.poll(() => esperando(p), { timeout: 60000 }).toBe(true); await p.close(); for (let n = 0; n < 4; n++) { const q = ult = await abre(c); if (await version(q) === num) return q; await q.waitForTimeout(4000); await q.close(); } throw Error("no llega la " + num); }
const suyo = async (p, donde) => { expect(await sesion(p), "sesión " + donde).toBe(CUATRO); expect(await dinero(p), "dinero " + donde).toBe("efectivo:40"); expect(enNube(CUATRO), "servidor " + donde).toBe("efectivo:40"); };
async function cancela(primero) { // un móvil con la 336 y la cuenta dentro abre el enlace y no pone la contraseña
  sirve = "336"; const c = await movil(), p = ult = await abre(c); expect(await version(p)).toBe("4.26.336");
  if (primero) { await alta(p, CUATRO); await efectivo(p, 40); await expect.poll(() => enNube(CUATRO), { timeout: 20000 }).toBe("efectivo:40"); } else { await hojaEntrar(p); await prueba(p, CUATRO, suya); await expect.poll(() => sesion(p), { timeout: 15000 }).toBe(CUATRO); await hola(p); await expect.poll(() => dinero(p), { timeout: 20000 }).toBe("efectivo:40"); }
  await expect.poll(() => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active); }), { timeout: 60000 }).toBe(true); await p.waitForTimeout(3000);
  const e = await enlaceDe(CUATRO); await p.goto("about:blank"); await p.goto(e); await lista(p); await expect(nueva(p)).toBeVisible();
  const no = async () => { await p.getByTestId("auth-nueva").getByRole("button", { name: "Cancelar" }).click(); await aviso(p, "no ha cambiado"); await expect(nueva(p)).toHaveCount(0); };
  await no(); await p.reload(); await lista(p); await expect(nueva(p), "al recargar en la 336 se vuelve a pedir").toBeVisible(); await no(); expect(await marca(p)).not.toBe(null); await suyo(p, "en la 336"); return [c, p];
}
async function poneDesdeLa330(p) { // con el servidor lento, la de antes sí enseña la hoja
  const e = await enlaceDe(CUATRO), otra = "clave-inventada-" + Date.now(); lenta = 4000; try { await p.goto("about:blank"); await p.goto(e); await lista(p); await expect(nueva(p)).toBeVisible({ timeout: 20000 }); } finally { lenta = 0; }
  await p.locator('input[type="password"]').fill(otra); await p.getByRole("button", { name: "Guardar contraseña" }).click(); await aviso(p, "Contraseña actualizada"); suya = otra; await p.waitForTimeout(2000);
}
const nadaPide = async (p) => { await p.waitForTimeout(5000); await expect(nueva(p)).toHaveCount(0); await expect(roto(p)).toHaveCount(0); expect(await marca(p)).toBe(null); };
await caso("cancelar en la 336 → vuelta atrás → contraseña nueva → 336: no pide nada", async () => {
  let [c, p] = await cancela(true); const antes = await claves(p); p = await cambia(c, p, "atras", "4.26.338"); expect(await marca(p), "la marca se borra al arrancar").toBe(null); await suyo(p, "en la vuelta atrás"); const hay = await claves(p); expect(antes.filter((k) => !hay.includes(k)), "no se pierde ninguna otra clave").toEqual([]);
  await poneDesdeLa330(p); p = await cambia(c, p, "336", "4.26.336"); await nadaPide(p); await suyo(p, "otra vez en la 336"); await c.close();
});
await caso("cancelar en la 336 → vuelta atrás → salir y entrada normal → 336: no pide nada", async () => {
  let [c, p] = await cancela(false); p = await cambia(c, p, "atras", "4.26.338"); expect(await marca(p)).toBe(null); await suyo(p, "en la vuelta atrás");
  await salir(p); await hojaEntrar(p); await prueba(p, CUATRO, suya); await expect.poll(() => sesion(p), { timeout: 15000 }).toBe(CUATRO); await expect.poll(() => dinero(p), { timeout: 20000 }).toBe("efectivo:40"); await p.waitForTimeout(3000);
  p = await cambia(c, p, "336", "4.26.336"); await nadaPide(p); await suyo(p, "otra vez en la 336"); await c.close();
});
await caso("CONTROL: con la 330 sin la limpieza, la 336 la vuelve a pedir ya cambiada", async () => {
  let [c, p] = await cancela(false); p = await cambia(c, p, "330", "4.26.330"); expect(await marca(p), "la 330 no la borra").not.toBe(null); await poneDesdeLa330(p); p = await cambia(c, p, "336", "4.26.336"); await expect(nueva(p)).toBeVisible({ timeout: 15000 }); await c.close(); return "así fallaba: la prueba distingue";
});
di(`peticiones al servidor local: ${visto.length}; con error 5xx: ${visto.filter((x) => / 5\d\d$/.test(x)).length}; tablas con error 4xx: ${[...new Set(visto.filter((x) => x.includes("/rest/") && / 4\d\d$/.test(x)))].join(" | ") || "ninguna"}`);
di(`CUENTAS rojos ${mal}`); await nav.close(); process.exit(mal ? 1 : 0);
