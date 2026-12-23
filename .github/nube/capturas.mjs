import fs from "node:fs"; import path from "node:path"; import http from "node:http"; import https from "node:https"; import { spawn, spawnSync } from "node:child_process"; import { createHash, generateKeyPairSync, randomBytes } from "node:crypto";
import { chromium, expect } from "@playwright/test";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, RAIZ = process.cwd(); fs.mkdirSync(SAL, { recursive: true });
const L = [], di = (l) => { console.log(l); L.push(l); fs.writeFileSync(path.join(SAL, "salida.txt"), L.join("\n") + "\n"); };
const sh = (c, o = {}) => { const r = spawnSync("bash", ["-c", c], { encoding: "utf8", maxBuffer: 1 << 28, ...o }); if (r.status !== 0 && !o.suave) { di("FALLA: " + c.slice(0, 120)); di((r.stdout + r.stderr).slice(-3000)); process.exit(3); } return r.stdout; };
const NUBE = /SUPABASE_URL: "https:\/\/([^"]+)"/.exec(fs.readFileSync("src/modules/00-core.js", "utf8"))[1], CLAVE_APP = /SUPABASE_ANON_KEY: "([^"]+)"/.exec(fs.readFileSync("src/modules/00-core.js", "utf8"))[1];
import { IDA, VUELVE } from "./sql.mjs";
const PUERTO = 4400, APP = "http://localhost:" + PUERTO + "/Aely/", API = "http://127.0.0.1:54321", BUZON = "http://127.0.0.1:54324";
// 23/12, run 51397057687: el 54324 estaba cogido y el servidor local no arrancó; lo más probable, una conexión de salida (cae en su rango). Se apartan los puertos fijos.
sh("sudo sysctl -qw net.ipv4.ip_local_reserved_ports=4400,4500,8083,8443,54320-54329");
// Desde aquí ningún proceso de la máquina puede llegar al proyecto real.
sh(`echo "127.0.0.1 ${NUBE}" | sudo tee -a /etc/hosts >/dev/null; getent hosts ${NUBE} | grep -q '^127'`);


const PAG = {};
for (const [n, sha, huella] of [["330", "ffed721008921b69897b0c7c2fe115302f948a81", "cd15a31455c1c6810845be9211148eda99c03aa5850c240fc321fe67ba213d21"]]) {
  const d = path.join(T, "p" + n);
  sh(`git clone -q --shared --no-checkout . ${d} && cd ${d} && git checkout -q $(git -C ${RAIZ} rev-parse ${sha}) && ln -s ${RAIZ}/node_modules node_modules && node scripts/build-app.mjs && node scripts/stamp-version.mjs && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs`);
  const h = createHash("sha256").update(fs.readFileSync(d + "/public/index.html")).digest("hex"); di(`pagina ${n}: ${h.slice(0, 12)} ${h === huella ? "la misma del paquete" : "DISTINTA del paquete"}`);
  if (h !== huella) process.exit(4); PAG[n] = d + "/public";
}


/* 2. Supabase local. Se quitan tres migraciones: programan tareas y una de ellas llama al proyecto real. */
const SB = path.join(T, "sb"); fs.mkdirSync(SB);
sh(`curl -fsSL -o ${T}/sb.tgz https://github.com/supabase/cli/releases/download/v3.2.0/supabase_linux_amd64.tar.gz && mkdir -p ${T}/bin && tar -xzf ${T}/sb.tgz -C ${T}/bin && cd ${SB} && ${T}/bin/supabase --version && ${T}/bin/supabase init </dev/null`);
const cfgF = SB + "/supabase/config.toml"; let cfg = fs.readFileSync(cfgF, "utf8");
const pon = (k, v) => { const re = new RegExp("^\\s*#?\\s*" + k + "\\s*=.*$", "m"); if (!re.test(cfg)) { di("config sin " + k); return; } cfg = cfg.replace(re, () => k + " = " + v); };
pon("site_url", `"${APP}"`); pon("additional_redirect_urls", `["${APP}", "http://localhost:${PUERTO}/**"]`); pon("email_sent", "1000"); pon("token_refresh", "1000"); pon("sign_in_sign_ups", "1000"); pon("token_verifications", "1000"); pon("max_frequency", '"1s"'); pon("minimum_password_length", "6");
cfg += `\n[functions.bank-callback]\nverify_jwt = false\n`; fs.writeFileSync(cfgF, cfg);
fs.mkdirSync(SB + "/supabase/migrations", { recursive: true });
for (const f of fs.readdirSync("supabase/migrations")) if (!/^(0011|0030|0034)_/.test(f)) { const s = fs.readFileSync("supabase/migrations/" + f, "utf8"); if (s.includes(NUBE)) { di("migración con la dirección real: " + f); process.exit(5); } fs.writeFileSync(SB + "/supabase/migrations/" + f, s); }
const SBX = `cd ${SB} && ${T}/bin/supabase`, t0 = Date.now();
const ARRANCA = `${SBX} start -x studio,imgproxy,edge-runtime,logflare,vector,realtime,storage-api,postgres-meta,supavisor > ${T}/start.txt 2>&1 || { grep -v -iE 'key|secret|token' ${T}/start.txt | tail -40; exit 1; }`;
// Lo que ya tuviera el puerto cogido antes de apartarlo se suelta solo: hasta tres intentos, y se dice quién era.
for (let i = 1; i <= 3; i++) {
  const r = spawnSync("bash", ["-c", ARRANCA], { encoding: "utf8", maxBuffer: 1 << 28 }); if (r.status === 0) break;
  if (i === 3 || !/address already in use/.test(r.stdout + r.stderr)) { di("FALLA: arrancar el servidor local"); di((r.stdout + r.stderr).slice(-3000)); process.exit(3); }
  di("puerto ocupado, intento " + i + ": " + sh("sudo ss -tanp | grep -E ':5432[0-9]' | head -5", { suave: true }).trim());
  sh(`${SBX} stop --no-backup >/dev/null 2>&1`, { suave: true }); await new Promise((r) => setTimeout(r, 65000));
}
di(`servidor local arriba en ${Math.round((Date.now() - t0) / 1000)} s: ` + sh("docker ps --format '{{.Image}}'").trim().split("\n").map((x) => x.split("/").pop()).join(", "));
const est = JSON.parse(sh(`${SBX} status -o json 2>/dev/null`).match(/\{[\s\S]*\}/)[0]), ANON = est.ANON_KEY || est.PUBLISHABLE_KEY; if (!ANON) { di("sin clave local; hay " + Object.keys(est).join(",")); process.exit(6); }
const db = sh("docker ps --format '{{.Names}}'").split("\n").find((x) => /_db_/.test(x));
const sql = (q) => { const r = spawnSync("docker", ["exec", "-i", db, "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-v", "ON_ERROR_STOP=1", "-c", q], { encoding: "utf8" }); if (r.status !== 0) throw Error("sql: " + r.stderr.slice(0, 300)); return r.stdout.trim(); };



/* 2 bis. Las funciones de la rama beta (las mismas de bancos), con el proveedor cambiado por un banco inventado de esta máquina. */
const GW = sh(`docker inspect ${db} --format '{{range .NetworkSettings.Networks}}{{.Gateway}} {{end}}'`).trim().split(" ")[0];
const vivas = new Set(["cta-0"]), leidas = []; let nSes = 0, saldo = "250.00";
const CTA = (u) => ({ uid: u, account_id: { iban: "ES00" + "0".repeat(20) }, name: "Cuenta inventada", currency: "EUR", identification_hash: "h-inventado" });
http.createServer((q, r) => {
  const u = new URL(q.url, "http://localhost:4500"), j = (c, o) => { r.writeHead(c, { "content-type": "application/json" }); r.end(JSON.stringify(o)); }; let b = "";
  q.on("data", (x) => (b += x)); q.on("end", () => {
    if (u.pathname === "/firma") { const v = u.searchParams.get("v"), s = u.searchParams.get("state"); r.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return r.end(`<h1>Banco inventado</h1><a id=firma href="${v}?code=c-${randomBytes(6).toString("hex")}&state=${s}">Firmar</a> <a id=no href="${v}?error=access_denied&state=${s}">Cancelar</a>`); }
    if (u.pathname === "/auth") { const d = JSON.parse(b); return j(200, { url: `http://localhost:4500/firma?v=${encodeURIComponent(d.redirect_url)}&state=${encodeURIComponent(d.state)}` }); }
    if (u.pathname === "/sessions" && q.method === "POST") { const n = ++nSes; vivas.add("cta-" + n); return j(200, { session_id: "ses-" + n, accounts: [CTA("cta-" + n)], access: { valid_until: new Date(Date.now() + 89 * 864e5).toISOString() } }); }
    if (u.pathname.startsWith("/sessions/")) { const n = u.pathname.split("-").pop(); if (q.method === "DELETE") { vivas.delete("cta-" + n); return j(200, { message: "OK" }); } return vivas.has("cta-" + n) ? j(200, { status: "AUTHORIZED", accounts: ["cta-" + n], accounts_data: [CTA("cta-" + n)] }) : j(200, { status: "EXPIRED" }); }
    const m = /^\/accounts\/([^/]+)\/(\w+)/.exec(u.pathname); if (!m) return j(404, { error: "NOT_FOUND" });
    leidas.push(m[1] + " " + m[2]); if (!vivas.has(m[1])) return j(401, { code: 401, error: "EXPIRED_SESSION" });
    return j(200, m[2] === "balances" ? { balances: [{ name: "x", balance_type: "CLBD", balance_amount: { amount: saldo, currency: "EUR" } }] } : { transactions: [] });
  });
}).listen(4500, "0.0.0.0");
fs.cpSync("supabase/functions", SB + "/supabase/functions", { recursive: true });
{ const f = SB + "/supabase/functions/_shared/enablebanking.ts", s = fs.readFileSync(f, "utf8"), x = s.replace('"https://api.enablebanking.com"', `"http://${GW}:4500"`); if (s === x) { di("no encuentro la dirección del proveedor"); process.exit(7); } fs.writeFileSync(f, x); }
const pem = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
fs.writeFileSync(T + "/f.env", `EB_APP_ID=inventado\nEB_PRIVATE_KEY=${pem}\nEB_REDIRECT_URL=${API}/functions/v1/bank-callback\nAPP_URL=${APP}\nTOKEN_ENCRYPTION_KEY=${randomBytes(32).toString("base64")}\n`);
const sirveF = spawn("bash", ["-c", `${SBX} functions serve --env-file ${T}/f.env > ${T}/fn.txt 2>&1`], { detached: true });
{ let ok = false; for (let i = 0; i < 90 && !ok; i++) { await new Promise((r) => setTimeout(r, 2000)); try { const r = await fetch(API + "/functions/v1/bank-callback?state=x&code=y", { redirect: "manual" }); ok = r.status === 302; } catch {} } if (!ok) { di("las funciones no arrancan"); di(fs.readFileSync(T + "/fn.txt", "utf8").split("\n").filter((l) => !/key|secret|token/i.test(l)).slice(-40).join("\n")); process.exit(8); } }
di("funciones de bancos arriba; proveedor inventado en esta máquina");

/* 3. Proxy de la nube (https, certificado de usar y tirar) y la web, que sirve una versión u otra. */
sh(`openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=${NUBE} -keyout ${T}/k.pem -out ${T}/c.pem 2>/dev/null`);
const visto = []; let nubeViva = true;
const prox = https.createServer({ key: fs.readFileSync(T + "/k.pem"), cert: fs.readFileSync(T + "/c.pem") }, (q, r) => {
  if (!nubeViva) return q.destroy();
  const h = { ...q.headers, host: "127.0.0.1:54321" }; if (h.apikey === CLAVE_APP) h.apikey = ANON; if (h.authorization === "Bearer " + CLAVE_APP) h.authorization = "Bearer " + ANON;
  const s = http.request(API + q.url.replace(CLAVE_APP, ANON), { method: q.method, headers: h }, (x) => { if (q.method !== "OPTIONS") visto.push(`${q.method} ${q.url.split("?")[0]}${/grant_type=(\w+)/.test(q.url) ? " " + RegExp.$1 : ""} ${x.statusCode}`); r.writeHead(x.statusCode, x.headers); x.pipe(r); });
  s.on("error", () => { r.writeHead(502); r.end(); }); q.pipe(s);
}); prox.on("upgrade", (_q, s) => s.destroy()); prox.listen(8443, "127.0.0.1");
let sirve = "330", webViva = true, webCorta = null;
const TIPO = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", json: "application/json; charset=utf-8", css: "text/css", webp: "image/webp", png: "image/png", svg: "image/svg+xml", woff2: "font/woff2", mp4: "video/mp4", jpg: "image/jpeg", wasm: "application/wasm" };
http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, APP).pathname); if (!webViva || (webCorta && webCorta(p))) return q.destroy();
  let f = p.startsWith("/Aely/") ? path.resolve(PAG[sirve], p.slice(6) || "index.html") : null;
  if (!f || !f.startsWith(PAG[sirve]) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end("404"); }
  const b = fs.readFileSync(f), et = '"' + createHash("md5").update(b).digest("hex") + '"', cab = { "content-type": TIPO[path.extname(f).slice(1)] || "application/octet-stream", etag: et, "cache-control": "max-age=600" }; // como GitHub Pages
  if (q.headers["if-none-match"] === et) { r.writeHead(304, cab); return r.end(); } r.writeHead(200, cab); r.end(b);
}).listen(PUERTO, "localhost");


/* 4. La app, a mano de persona. */
const UNO = "uno@example.test", DOS = "dos@example.test", TRES = "tres@example.test", VIEJA = "una-clave-inventada-larga", NUEVA = "otra-clave-inventada-larga";
const nav = await chromium.launch({ args: [`--host-resolver-rules=MAP ${NUBE} 127.0.0.1:8443, MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1`] });
const movil = async () => { const c = await nav.newContext({ viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true, locale: "es-ES", timezoneId: "Europe/Madrid", ignoreHTTPSErrors: true }); c.setDefaultTimeout(20000); await c.addInitScript(() => { try { if (/[?&]bank=/.test(location.search)) sessionStorage.setItem("_avisos", "[]"); new MutationObserver(() => { for (const e of document.querySelectorAll(".toast")) { const l = JSON.parse(sessionStorage.getItem("_avisos") || "[]"), x = e.textContent; if (x && l[l.length - 1] !== x) { l.push(x); sessionStorage.setItem("_avisos", JSON.stringify(l)); } } }).observe(document, { childList: true, subtree: true, characterData: true }); } catch {} }); return c; };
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
async function caso(n, f) { ult = null; const i = visto.length, t = Date.now(); try { const x = await f(); di(`OK  ${n} (${Math.round((Date.now() - t) / 1000)} s)${x ? " · " + x : ""}`); } catch (e) { mal++; di(`NO  ${n}: ${String(e && e.message).replace(/\u001b\[\d+m/g, "").slice(0, 700)}`); if (ult) await ult.screenshot({ path: path.join(SAL, "no-" + n.replace(/\W+/g, "-").slice(0, 50) + ".png") }).catch(() => {}); } const v = visto.slice(i).filter((x) => x.includes("/functions/")); di("      servidor: " + [...new Set(v)].join(" | ").slice(0, 500)); }


const U = {};
const uid = (m) => sql(`select id from auth.users where email='${m}'`);
const fila = (m, b = "CaixaBank") => JSON.parse(sql(`select coalesce((select to_jsonb(l) from public.bank_links l join auth.users u on u.id=l.user_id where u.email='${m}' and l.aspsp_name='${b}'),'{}'::jsonb)`));
const todas = () => sql("select coalesce(jsonb_agg(to_jsonb(l) order by l.id),'[]'::jsonb) from public.bank_links l");
const clase = (s) => s == null ? "vacío" : s.startsWith("confirm:") ? "sin confirmar" : "esperando al banco" + (s.endsWith(".app") ? " (app)" : " (web)");
const limpiaCupo = () => sql("delete from public.rate_limits");
// Lo que hacía la función de antes al pulsar: la fila buena pasa a «a medias» y se pisan la fecha y la hora.
const corta = (m, min = 180) => { limpiaCupo(); sql(`update public.bank_links l set status='pending', state=gen_random_uuid()::text||'.c.app', state_issued_at=now()-interval '${min} minutes', updated_at=now()-interval '${min} minutes', valid_until=now()+interval '89 days', renov=null, renov_issued_at=null from auth.users u where u.id=l.user_id and u.email='${m}' and l.aspsp_name='CaixaBank'`); };
// La hoja «Resultado de la sincronización» sale tras cada lectura a mano y tapa la barra: se cierra como una persona.
const cierraHoja = async (p, ms) => { const h = p.locator(".sync-report"); if (!await h.waitFor({ state: "visible", timeout: ms }).then(() => true, () => false)) return; await h.getByRole("button", { name: "Cerrar", exact: true }).click(); await expect(h).toHaveCount(0); };
const irCartera = async (p) => { await cierraHoja(p, 300); await avisos(p); await p.locator('.botnav-tab[data-tour="cartera"]').click(); await p.waitForTimeout(700); };
const recon = (p) => p.locator(".page-scroll-host").getByRole("button", { name: /^Reconectar Caixa/ });
const renov = (p) => p.locator(".page-scroll-host").getByRole("button", { name: /^Renovar el permiso de Caixa/ });
const recarga = async (p, u) => { await (u ? p.goto(u) : p.reload()); await lista(p); await p.waitForTimeout(2500); };
const sincro = async (p) => { limpiaCupo(); const i = visto.length; await irCartera(p); await p.locator(".page-scroll-host").getByRole("button", { name: /Sincronizar bancos/i }).first().click(); await expect.poll(() => visto.slice(i).filter((x) => x.includes("/bank-sync")).length, { timeout: 30000 }).toBeGreaterThan(0); await cierraHoja(p, 10000); await p.waitForTimeout(1500); return visto.slice(i).filter((x) => x.includes("/bank-sync")).join(","); };
const entra = async (c, m) => { const p = ult = await abre(c); await hojaEntrar(p); await prueba(p, m, VIEJA); await expect.poll(() => sesion(p), { timeout: 20000 }).toBe(m); await hola(p); await expect.poll(() => dinero(p), { timeout: 20000 }).toContain("efectivo:80"); return p; };
const marca = (p) => p.evaluate(() => ({ marca: !!localStorage.getItem("mc_bk_pend"), sesion: Object.keys(localStorage).some((k) => /auth-token$/.test(k)) }));
const banco = async (p) => { await p.waitForURL(/localhost:4500\/firma/, { timeout: 30000 }); };
const pulsaRecon = async (p) => { limpiaCupo(); await irCartera(p); await expect(recon(p)).toBeVisible({ timeout: 25000 }); await recon(p).click(); await banco(p); };
const foto = (p, n) => p.screenshot({ path: path.join(SAL, n + ".png") });
// Se mira lo apuntado y no el aviso en vivo: el de la lectura siguiente lo pisa en menos de un segundo.
const salio = (p, x) => expect.poll(() => p.evaluate(() => sessionStorage.getItem("_avisos") || ""), { timeout: 20000 }).toContain(x);
const conectado = (p) => salio(p, "Banco conectado");

await caso("preparar: cuenta inventada con 80 € y CaixaBank conectado en su móvil", async () => {
  U.casa = await movil(); const p = U.p = ult = await abre(U.casa); expect(await version(p)).toBe("4.26.330");
  await alta(p, UNO); await efectivo(p, 80); await expect.poll(() => enNube(UNO), { timeout: 20000 }).toContain("efectivo:80");
  await p.evaluate(() => { bankConnectOnce("CaixaBank", "ES").then((d) => { location.href = d.url; }); }); await banco(p); await p.locator("#firma").click(); await lista(p); await conectado(p);
  await expect.poll(() => fila(UNO).status, { timeout: 15000 }).toBe("active"); await p.waitForTimeout(4000); U.ses1 = fila(UNO).session_id; U.cta1 = fila(UNO).account_uid;
  sql(`update public.bank_links set valid_until=now()+interval '7 days'`); await recarga(p); await irCartera(p); await expect(renov(p)).toBeVisible({ timeout: 15000 }); await foto(p, "1-renovar-7-dias"); return "sale «Renovar» con 7 días";
});
await caso("la fila cortada: su móvil enseña «Reconectar»", async () => {
  const p = ult = U.p; corta(UNO); await sincro(p); await recarga(p); await irCartera(p); await expect(recon(p)).toBeVisible({ timeout: 15000 }); await expect(renov(p)).toHaveCount(0); await foto(p, "2-reconectar"); await p.waitForTimeout(4000);
});
await caso("INCÓGNITO en otro aparato, de principio a fin en la misma ventana", async () => {
  const c = await movil(), p = ult = await entra(c, UNO); await foto(p, "3-incognito-dentro"); await pulsaRecon(p); const pags = c.pages().length;
  const f = fila(UNO); expect(clase(f.state)).toBe("esperando al banco (web)"); await foto(p, "4-banco");
  await p.locator("#firma").click(); await lista(p); await conectado(p); const g = fila(UNO); expect(g.status).toBe("active"); expect(g.state).toBe(null); expect(g.session_id).not.toBe(U.ses1); expect(g.account_uid).not.toBe(U.cta1);
  expect(await dinero(p)).toContain("efectivo:80"); await p.waitForTimeout(5000); expect(enNube(UNO)).toContain("efectivo:80"); await foto(p, "5-incognito-conectado"); U.vieja = p.url(); await c.close(); return `ventanas: ${pags}; el permiso queda en el servidor; el efectivo no cambia`;
});
await caso("SU MÓVIL después, sin repetir nada y con el incógnito ya cerrado", async () => {
  const p = ult = U.p; saldo = "321.00"; const i = leidas.length; await recarga(p); expect(await sesion(p)).toBe(UNO); const s = await sincro(p); await irCartera(p); await expect(recon(p)).toHaveCount(0); expect(leidas.slice(i).some((x) => / balances/.test(x)), "lee el banco").toBe(true);
  expect(await dinero(p)).toContain("efectivo:80"); await expect(p.locator(".page-scroll-host")).toContainText("321"); await foto(p, "6-movil-despues"); return `lectura: ${s}; saldo nuevo a la vista`;
});
await caso("NO vale si la vuelta cae en otra ventana (sin sesión, y con sesión)", async () => {
  corta(UNO); const c = await movil(), p = ult = await entra(c, UNO); await sincro(p); await pulsaRecon(p); const h = await p.locator("#firma").getAttribute("href");
  const c2 = await movil(), q = ult = await c2.newPage(); await q.goto(h); await lista(q); await q.waitForTimeout(4000); const u = q.url(); const a = fila(UNO); expect(a.status).toBe("pending"); expect(clase(a.state)).toBe("sin confirmar"); await c2.close();
  corta(UNO); limpiaCupo(); await recarga(p, APP); await pulsaRecon(p); const h2 = await p.locator("#firma").getAttribute("href"); const c3 = await movil(), r = ult = await entra(c3, UNO); await r.goto(h2); await lista(r); await salio(r, "La autorización no cuadra"); const b = fila(UNO); expect(b.status).toBe("pending"); expect(clase(b.state)).toBe("sin confirmar"); await c3.close(); await c.close(); return "queda a medias y sin confirmar";
});
await caso("SÍ vale si vuelve en otra pestaña de la MISMA ventana de incógnito", async () => {
  corta(UNO); const c = await movil(), p = ult = await entra(c, UNO); await sincro(p); await pulsaRecon(p); const h = await p.locator("#firma").getAttribute("href"); const q = ult = await c.newPage(); await q.goto(h); await lista(q); await conectado(q); expect(fila(UNO).status).toBe("active"); await c.close();
});
await caso("más de 30 minutos en el banco: no se completa", async () => {
  corta(UNO); const c = await movil(), p = ult = await entra(c, UNO); await sincro(p); await pulsaRecon(p); sql("update public.bank_links set state_issued_at=now()-interval '31 minutes'"); await p.locator("#firma").click(); await lista(p); await p.waitForTimeout(2500); const f = fila(UNO); expect(f.status).toBe("pending"); U.fallo = sql("select coalesce(string_agg(message||' / '||platform,', '),'nada') from public.app_events where message like 'BANK-CALLBACK%'"); await c.close(); return "registro: " + U.fallo;
});
await caso("el banco vuelve con un error: qué queda guardado", async () => {
  corta(UNO); sql("delete from public.app_events"); const c = await movil(), p = ult = await entra(c, UNO); await sincro(p); await pulsaRecon(p); const a = fila(UNO); await p.locator("#no").click(); await lista(p); await p.waitForTimeout(2500); const b = fila(UNO); expect(b).toEqual(a); const n = sql("select count(*) from public.app_events where message like 'BANK-CALLBACK%'"); await foto(p, "7-error-banco"); await c.close(); expect(n).toBe("0"); return "la fila no cambia y no queda apunte: igual que si no hubiera vuelto";
});

/* La vuelta atrás, en el mismo Postgres con las migraciones de verdad. */
const corre = (q, m = UNO) => { const r = spawnSync("docker", ["exec", "-i", db, "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-v", "ON_ERROR_STOP=1"], { encoding: "utf8", input: q.replaceAll("__UID__", uid(m)) }); return r.status === 0 ? r.stdout.trim() : "ERROR " + ((/PARA: [^\n]*/.exec(r.stderr) || [r.stderr.slice(0, 300)])[0]); };
const intacta = async (n, prep, espera) => caso("ida, no toca nada: " + n, async () => { corta(UNO); const b = fila(UNO); expect(b.session_id, "la fila de partida tiene permiso").toBeTruthy();
  try { sql(prep); const a = todas(), r = corre(IDA); expect(r).toMatch(espera); expect(todas()).toBe(a); return r; }
  // Cada caso devuelve lo que quitó: corta() no lo repone y el siguiente empezaría sin permiso.
  finally { sql(`update public.bank_links set session_id='${b.session_id}', accounts=$j$${JSON.stringify(b.accounts)}$j$::jsonb where id='${b.id}'`); } });
const F = "update public.bank_links l set ", W = ` from auth.users u where u.id=l.user_id and u.email='${UNO}' and l.aspsp_name='CaixaBank'`;
await caso("preparar: otra cuenta con CaixaBank a medias y otro banco a medias en la misma", async () => {
  const c = await movil(), p = ult = await abre(c); await alta(p, DOS); await c.close();
  const pon = (m, b) => sql(`insert into public.bank_links (user_id,aspsp_name,state,session_id,account_uid,status,valid_until,accounts,state_issued_at) values ('${uid(m)}','${b}',gen_random_uuid()::text||'.c.app','ses-otra','cta-otra','pending',now()+interval '89 days','[{"uid":"cta-otra"}]',now()-interval '3 hours')`); pon(DOS, "CaixaBank"); pon(UNO, "Revolut"); expect(JSON.parse(todas()).length).toBe(3);
});
await intacta("intento de hace 10 minutos", F + "state_issued_at=now()-interval '10 minutes'" + W, /menos de 35/);
await intacta("permiso nuevo sin confirmar", F + "state='confirm:abc'" + W, /sin confirmar/);
await intacta("sin permiso anterior", F + "session_id=null" + W, /no hay permiso anterior/);
await intacta("sin cuentas", F + "accounts='[]'" + W, /sin cuentas/);
await intacta("renovación esperando", F + "renov='{\"x\":1}'" + W, /renovacion esperando/);
await intacta("ya activa", F + "status='active'" + W, /no esta a medias/);
await caso("ida, no toca nada: cuenta sin ese banco", async () => { const a = todas(), r = corre(IDA.replaceAll("__UID__", "00000000-0000-4000-8000-000000000000")); expect(r).toMatch(/no hay fila/); expect(todas()).toBe(a); return r; });
await caso("ida sin poner el id: da error y no toca nada", async () => { const a = todas(), r = corre(IDA.replaceAll("__UID__", "__SIN_ID__")); expect(r).toMatch(/^ERROR/); expect(todas()).toBe(a); });
await caso("ida y marcha atrás: solo su fila, y vuelve idéntica", async () => {
  corta(UNO); const a = JSON.parse(todas()), r = corre(IDA); expect(r).toMatch(/^IDA HECHA\|active\|2026-12-30/); const b = JSON.parse(todas()); let dif = [];
  a.forEach((x, i) => { for (const k in x) if (JSON.stringify(x[k]) !== JSON.stringify(b[i][k])) dif.push((x.id === fila(UNO).id ? "" : "OTRA FILA ") + k); }); expect(dif.sort()).toEqual(["state", "status", "updated_at", "valid_until"]);
  const r2 = corre(IDA); expect(r2).toMatch(/no esta a medias/); expect(JSON.parse(todas())).toEqual(b); const v = corre(VUELVE); expect(v).toBe("MARCHA ATRAS HECHA"); expect(JSON.parse(todas())).toEqual(a); expect(corre(VUELVE)).toMatch(/0 copias/); expect(JSON.parse(todas())).toEqual(a); return "cambia: " + dif.join(", ");
});
await caso("la copia no la lee la app", async () => { for (const q of ["anon", "authenticated"]) { let e = ""; try { sql(`set role ${q}; select count(*) from copia.enlace_vuelto`); } catch (x) { e = String(x.message); } expect(e).toMatch(/permission denied/); } });
await caso("tras la ida, su móvil: lee el banco con el permiso de antes y sigue el botón «Renovar»", async () => {
  sql(`delete from public.bank_links where aspsp_name='Revolut'`); const p = ult = U.p; await sincro(p); await irCartera(p); await expect(recon(p)).toBeVisible({ timeout: 15000 }); const antes = fila(UNO); expect(corre(IDA)).toMatch(/^IDA HECHA/); saldo = "444.00";
  await recarga(p); await sincro(p); await irCartera(p); await expect(recon(p)).toHaveCount(0); await expect(renov(p)).toBeVisible({ timeout: 15000 }); await expect(p.locator(".page-scroll-host")).toContainText("444"); expect(fila(UNO).session_id).toBe(antes.session_id); expect(fila(UNO).status).toBe("active"); await foto(p, "8-tras-la-ida");
  const v = corre(VUELVE); expect(v).toBe("MARCHA ATRAS HECHA"); const d = fila(UNO); delete d.last_sync; const e = { ...antes }; delete e.last_sync; expect(d).toEqual(e); return "y la marcha atrás vale también después de leer el banco";
});
await caso("el botón a las 9:00 del 24/12 y hasta el 30", async () => {
  expect(corre(IDA)).toMatch(/^IDA HECHA/); const p = ult = U.p, r = []; await recarga(p); r.push(...await p.evaluate(() => ["2026-12-24T09:00:00+01:00", "2026-12-27T09:00:00+01:00", "2026-12-30T09:00:00+01:00"].map((h) => { const x = bancosQueCaducan({ bankIssues: [], accounts: [], settings: {} }, [{ aspsp_name: "CaixaBank", status: "active", valid_until: "2026-12-30T11:00:00+00:00", accounts: [{ uid: "a" }] }], Date.parse(h)); return x.length ? x[0].dias : null; }))); expect(r).toEqual([6, 3, 0]); return "días que dice: " + r.join(", ");
});
await caso("tras la ida, «Renovar» y cancelar en el banco: no se corta", async () => {
  const p = ult = U.p; limpiaCupo(); await recarga(p); await irCartera(p); await renov(p).click(); await banco(p); await p.locator("#no").click(); await lista(p); await p.waitForTimeout(2000); expect(fila(UNO).status).toBe("active"); await sincro(p); expect(fila(UNO).status).toBe("active"); const a = todas(), v = corre(VUELVE); expect(v).toMatch(/ya no esta como/); expect(todas()).toBe(a); return "y la marcha atrás ya no pisa";
});
await caso("tras la ida, «Renovar» y firmar: entra el permiso nuevo y la marcha atrás no lo pisa", async () => {
  const p = ult = U.p; limpiaCupo(); await recarga(p, APP); await irCartera(p); const a0 = fila(UNO).session_id; await renov(p).click(); await banco(p); await p.locator("#firma").click(); await lista(p); await conectado(p); await p.waitForTimeout(5000); const f = fila(UNO); expect(f.status).toBe("active"); expect(f.session_id).not.toBe(a0); const a = todas(); expect(corre(VUELVE)).toMatch(/ya no esta como/); expect(todas()).toBe(a);
});
await caso("LÍMITE: si el banco ya anuló el permiso de antes, la app vuelve a pedir «Reconectar»", async () => {
  sql("update copia.enlace_vuelto set deshecho_at=now() where deshecho_at is null"); corta(UNO); vivas.clear(); expect(corre(IDA)).toMatch(/^IDA HECHA/); const p = ult = U.p; await recarga(p); await sincro(p); await irCartera(p); expect(fila(UNO).status).toBe("expired"); await expect(recon(p)).toBeVisible({ timeout: 15000 }); return "no se pierde nada, pero no arregla";
});
di("lecturas al banco inventado: " + leidas.length); di(`VUELTA rojos ${mal}`); await nav.close(); try { process.kill(-sirveF.pid); } catch {} process.exit(mal ? 1 : 0);
