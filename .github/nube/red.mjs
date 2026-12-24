/* La actualizacion se corta a medias y la PRIMERA apertura siguiente es CON red.
   node red.mjs <desde> <hasta> <modo> <carpeta> <puerto> [control]
   modo: limpio | index (./) | app (./index.html) | trozos | instala | sincopia
   rapido: abre Copias nada mas arrancar. control: apunta (un gasto tecleado de verdad) | calla (un centimo cambiado en el movil, sin nube): la sonda TIENE que salir roja.
   Nube imitada en la red (SDK de verdad, helpers/nube-falsa.mjs); nada sale del PC. */
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import crypto from "node:crypto";
const [de, a, modo, sale, puerto, control = ""] = process.argv.slice(2);
const CL = process.env.REDV_CL, PK = process.env.REDV_PK, MIO = process.env.PK331;
const { chromium, devices } = createRequire(CL + "/package.json")("@playwright/test"); const { nubeFalsa } = await import(pathToFileURL(CL + "/e2e/helpers/nube-falsa.mjs"));
const D = (v) => (v === "331" ? MIO : PK + v); fs.mkdirSync(sale, { recursive: true });
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const s = { raiz: D(de), corta: () => false, nube: true, dadas: [], cortadas: [] };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(new URL(q.url, "http://x").pathname); if (!u.startsWith("/Aely/")) { r.writeHead(404); return r.end(); } u = u.slice(5); if (u.endsWith("/")) u += "index.html";
  if (s.corta(u)) { s.cortadas.push(u); q.socket.destroy(); return; }
  const f = path.join(s.raiz, u); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  s.dadas.push(u); r.writeHead(200, { "content-type": T[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); r.end(fs.readFileSync(f));
});
await new Promise((k) => srv.listen(+puerto, "127.0.0.1", k)); const url = `http://127.0.0.1:${puerto}/Aely/`, espera = (ms) => new Promise((k) => setTimeout(k, ms));
const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "redv-"));
const ctx = await chromium.launchPersistentContext(perfil, { ...devices["Pixel 5"], locale: "es-ES", timezoneId: "Europe/Madrid", headless: true, args: ["--mute-audio", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"] });
const nube = await nubeFalsa(ctx), YO = { id: "00000000-0000-4000-8000-0000000000a1", email: "inventado@example.invalid", clave: "clave-inventada" }; nube.usuarios.set(YO.email, YO);
await ctx.route(/\.supabase\.co\//, (r) => (s.nube ? r.fallback() : r.abort()));

/* --- lo que se vigila --- */
const pet = []; // toda peticion a la nube que no sea leer
const LEE = /\/rpc\/datos_mi_dueno$|\/functions\/v1\/prices$/;
ctx.on("request", (q) => { const u = new URL(q.url()), m = q.method(); if (!/supabase\.co$/.test(u.hostname) || /^(GET|HEAD|OPTIONS)$/.test(m)) return;
  let b = q.postData() || ""; let campos = "", uso = ""; try { const j = JSON.parse(b), x = Array.isArray(j) ? j[0] : j; campos = Object.keys(x || {}).join(","); if (/app_events$/.test(u.pathname)) { campos = `${x.kind}:${x.message} [${x.app_version}]`; if (/^(use|perf)$/.test(x.kind)) uso = campos; } } catch (e) {}
  pet.push({ ms: Date.now(), m, ruta: u.pathname, lectura: LEE.test(u.pathname), sesion: u.pathname.startsWith("/auth/"), uso, n: b.length, campos, cuerpo: b }); });
const esc = []; // toda escritura en el almacen del movil
await ctx.exposeBinding("__anota", (_, x) => { esc.push(Object.assign({ ms: Date.now() }, x)); });
await ctx.addInitScript(() => {
  const P = Storage.prototype, pon = P.setItem, quita = P.removeItem, orden = (t) => { try { return JSON.stringify(JSON.parse(t).map((e) => JSON.stringify(Object.keys(e).sort().map((k) => [k, e[k]]))).sort()); } catch (e) { return t; } };
  const di = (x) => { try { window.__anota(x); } catch (e) {} };
  P.setItem = function (k, v) { if (this === localStorage) { const antes = this.getItem(k); di({ k, igual: antes === String(v), cambia: /_exp$/.test(k) ? orden(antes) !== orden(String(v)) : antes !== String(v) }); } return pon.call(this, k, v); };
  P.removeItem = function (k) { if (this === localStorage && this.getItem(k) != null) di({ k, borrada: true, cambia: true }); return quita.call(this, k); };
  const lim = P.clear; P.clear = function () { if (this === localStorage) di({ k: "*TODO*_exp", borrada: true, cambia: true }); return lim.call(this); };
});

/* --- cartera inventada: 78 movimientos de julio a diciembre --- */
const uuid = (n) => `550e8400-e29b-41d4-a716-4466554${String(n).padStart(5, "0")}`, iso = (d, h = 10) => `${d}T${String(h).padStart(2, "0")}:00:00.000Z`;
const mov = []; const pon = (d, amount, category, merchant, x) => mov.push({ id: uuid(mov.length + 1), date: iso(d, 8 + (mov.length % 10)), amount, category, merchant, ent: mov.length % 3 ? "sabadell" : "revolut", source: "manual", ...x });
const CAT = [["super", "Super Inventado"], ["restaurantes", "Bar Inventado"], ["transporte", "Tren Inventado"], ["ocio", "Cine Inventado"], ["casa", "Ferretería Inventada"], ["salud", "Farmacia Inventada"], ["otros", "Quiosco Inventado"]];
["07", "08", "09", "10", "11", "12"].forEach((m, i) => { const y = "2026-" + m + "-";
  pon(y + "02", -(1500 + i), "ingreso", "Nómina Inventada SL", { ent: "sabadell" }); pon(y + "14", 12.99, "suscripciones", "Netflix", { ent: "sabadell" }); pon(y + "09", 6.99, "suscripciones", "Spotify", { ent: "sabadell" });
  for (let k = 0; k < 10; k++) { const c = CAT[(k + i) % CAT.length]; pon(y + String(3 + k * 2).padStart(2, "0"), +(7.35 + k * 3.17 + i * 1.11).toFixed(2), c[0], c[1] + " " + (k + 1)); } });
pon("2026-12-05", 760, "casa", "Sofá Inventado"); // agota el limite: asi sale la despensa
const estado = { fx: 0.92, budget: 900, monthStartNet: 5000, history: [], onboarded: true, tourSeen: true, _dataVer: 6, setupHint: false, streak: 0,
  accounts: [{ id: "c1", ent: "sabadell", name: "Cuenta inventada", role: "diario", spendFrom: true, value: 2380.55 }, { id: "c2", ent: "revolut", name: "Otra inventada", value: 415.2 }],
  goals: [{ id: "g1", name: "Viaje inventado", emoji: "✈️", target: 1000, saved: 250, done: false, createdAt: "2026-08-01T10:00:00Z" }, { id: "g2", name: "Colchón inventado", target: 3000, saved: 900, done: false, createdAt: "2026-07-01T10:00:00Z" }],
  fixed: [{ id: "f1", name: "Comunidad inventada", amount: 95, freq: "mes", day: 28, account: "sabadell" }, { id: "f2", name: "Luz inventada", amount: 48.3, freq: "mes", day: 20, account: "sabadell" }],
  debts: [{ id: "d1", name: "Préstamo inventado", value: 2400, original: 3600, monthly: 100, day: 5, account: "sabadell" }],
  investments: [], assets: [], flows: [], oneoffs: [], aportaciones: [], shared: [], catOverrides: {}, obAccounts: [], obLabels: {}, verNotes: [], reservaLog: [], settings: { autoPrices: false, theme: "green", lang: "es", globito: true, expenseBanks: ["sabadell", "revolut"] } };

const fallos = []; let navs = 0;
const lista = (p) => p.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 40000 });
const vigila = (p) => p.evaluate(() => { window.__avisos = []; let ult = ""; new MutationObserver(() => { const x = document.querySelector(".toast"), t = x ? x.textContent : ""; if (t && t !== ult) window.__avisos.push(t); ult = t; }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
async function abre(entra = "") { const p = await ctx.newPage(); p.on("pageerror", (e) => fallos.push(String(e).slice(0, 200))); navs = 0; p.on("request", (q) => { if (q.isNavigationRequest() && q.frame() === p.mainFrame()) navs++; });
  await p.goto(url + entra); await lista(p); await vigila(p); await p.locator(".wn-panel button").last().click({ timeout: 2500 }).catch(() => {}); return p; }
const ver = (p) => p.evaluate(() => CONFIG.APP_VERSION);
const sw = (p) => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? [r.installing, r.waiting, r.active].filter(Boolean).map((w) => w.state).join() : ""; });
const foto = (p) => p.evaluate(() => { const L = (k) => JSON.parse(localStorage.getItem(k) || "null"), tk = Object.keys(localStorage).find((k) => /auth-token$/.test(k)); return { e: L("micartera_v3"), x: L("micartera_v3_exp"), sesion: tk ? JSON.parse(localStorage.getItem(tk)).user.id : null, claves: Object.keys(localStorage).sort() }; });
const portadas = (p) => p.evaluate(async () => { const o = {}; for (const k of await caches.keys()) { const c = await caches.open(k); for (const u of ["./", "./index.html"]) { const r = await c.match(u); o[k + " " + u] = r ? ((await r.text()).match(/APP_VERSION: ?"([^"]+)"/) || [])[1] : "no está"; } } return o; });
const md = (x) => crypto.createHash("md5").update(x).digest("hex");
const mezcla = async (p) => { const v = await ver(p), suyo = [de, a].find((k) => fs.readFileSync(D(k) + "/index.html", "utf8").includes(`APP_VERSION:"${v}"`)), o = [];
  for (const f of fs.readdirSync(D(suyo)).filter((x) => /^[\w-]+\.js$/.test(x) && x !== "sw.js")) { const h = await p.evaluate(async (f) => { const r = await caches.match("./" + f, { ignoreSearch: true }); return r ? r.text() : null; }, f); if (h === null) o.push(f + ":FALTA"); else if (md(h) !== md(fs.readFileSync(D(suyo) + "/" + f, "utf8"))) o.push(f + ":DE OTRA"); }
  return o; };
const quieta = async (ms = 5000, tope = 45000) => { const fin = Date.now() + tope; while (Date.now() < fin) { const u = Math.max(0, ...pet.filter((x) => !x.lectura).map((x) => x.ms), ...esc.filter((x) => /_exp$/.test(x.k)).map((x) => x.ms)); if (Date.now() - u > ms) return true; await espera(300); } return false; };
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((y) => [y, x[y]])) : x));
/* movimiento a movimiento */
function compara(A, B) { const r = { antes: A.x.length, ahora: B.x.length, faltan: [], sobran: [], distintos: [] }; const m = new Map(B.x.map((e) => [e.id, e]));
  for (const e of A.x) { const f = m.get(e.id); if (!f) { r.faltan.push(e.id); continue; } m.delete(e.id); const c = [...new Set([...Object.keys(e), ...Object.keys(f)])].filter((k) => canon(e[k]) !== canon(f[k])); if (c.length) r.distintos.push({ id: e.id, campos: c.map((k) => `${k}: ${canon(e[k])} → ${canon(f[k])}`) }); }
  r.sobran = [...m.values()].map((e) => `${e.date} ${e.amount} ${e.merchant}`); r.repetidos = B.x.length - new Set(B.x.map((e) => e.id)).size; r.suma = [A, B].map((q) => q.x.reduce((t, e) => t + Math.round(e.amount * 100), 0));
  r.igual = !r.faltan.length && !r.sobran.length && !r.distintos.length && !r.repetidos;
  r.resto = {}; for (const k of ["accounts", "budget", "goals", "fixed", "debts"]) r.resto[k] = canon(A.e[k]) === canon(B.e[k]) ? "igual" : `${canon(A.e[k])} → ${canon(B.e[k])}`;
  r.otras = Object.keys({ ...A.e, ...B.e }).filter((k) => !(k in r.resto) && canon(A.e[k]) !== canon(B.e[k])); r.otrasQue = Object.fromEntries(r.otras.map((k) => [k, ((x, y) => { let i = 0; while (i < x.length && x[i] === y[i]) i++; return "…" + x.slice(Math.max(0, i - 40), i + 60) + " → …" + y.slice(Math.max(0, i - 40), i + 60); })(canon(A.e[k]) || "", canon(B.e[k]) || "")])); r.restoIgual = Object.values(r.resto).every((x) => x === "igual"); return r; }
const enNube = () => { const t = nube.tablas, e = (t.expenses || []).slice().sort((x, y) => (x.id < y.id ? -1 : 1)), d = (t.app_state || [])[0]; return { filas: e.length, gastos: md(canon(e)), estado: d ? md(canon(d)) : null, copias: md(canon(t.state_backups || [])), otras: md(canon(Object.fromEntries(Object.entries(t).filter(([k, v]) => v.length && !/^(expenses|app_state|state_backups|app_events)$/.test(k))))) }; };
const cuenta = (d0, e0) => { const P = pet.slice(d0), E = esc.slice(e0), corto = (x) => `${x.m} ${x.ruta} (${x.n} B) ${x.campos}`.slice(0, 220); return { escrituras: P.filter((x) => !x.lectura && !x.sesion && !x.uso).map(corto), uso: P.filter((x) => x.uso).map((x) => x.uso), sesion: P.filter((x) => x.sesion).map(corto), lecturasPost: P.filter((x) => x.lectura).length,
  historico: E.filter((x) => /_exp$/.test(x.k)).length, historicoCambia: E.filter((x) => /_exp$/.test(x.k) && x.cambia).length, otras: [...new Set(E.filter((x) => x.cambia && !/_exp$/.test(x.k)).map((x) => x.k))] }; };

/* --- las pantallas, sin recargar: es la misma primera apertura --- */
const visible = (l, ms = 12000) => l.first().waitFor({ state: "visible", timeout: ms });
async function pantallas(p, pre) { const o = {};
  let v0; const mira = async (n, f) => { await p.evaluate(() => { window.__avisos.length = 0; }); v0 = await ver(p); let r; try { r = { ok: true, vio: await f() }; } catch (e) { r = { ok: false, err: String(e).split("\n").slice(0, 2).join(" ").slice(0, 260) }; }
    r.avisos = await p.evaluate(() => window.__avisos.slice()); const v1 = await ver(p); if (v1 !== v0) r.cambioVersion = v0 + "→" + v1; await p.screenshot({ path: `${sale}/${pre}-${n}.png` }).catch(() => {}); o[n] = r; };
  const txt = (l) => l.first().innerText().then((x) => x.replace(/\s+/g, " ").slice(0, 160));
  const pest = (t) => p.locator(`.botnav-tab[data-tour="${t}"]`).click({ timeout: 8000 });
  const ajuste = async (clave) => { await p.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings"))); await visible(p.locator(".settings-push.open"));
    const ok = await p.evaluate((k) => { const x = t(k).trim(), b = [...document.querySelectorAll(".settings-push.open button.set-row")].find((b) => (b.querySelector(".sr-lb") || b).textContent.trim() === x); if (b) b.click(); return !!b; }, clave); if (!ok) throw new Error("no hay fila " + clave); };
  const titulo = (k) => p.locator(".sub-push-h h1").filter({ hasText: k });
  const vuelve = async () => { for (let i = 0; i < 6; i++) { const q = await p.evaluate(() => { const b = [...document.querySelectorAll('.sub-push-h .back,.settings-push.open .back,.settings-push.open [data-act="back"]')].filter((x) => x.offsetParent !== null || x.getClientRects().length).pop(); if (b) { b.click(); return true; } return false; }); await p.waitForTimeout(600); if (!q) break; } };
  await mira("despensa", async () => { await pest("inicio"); const f = p.getByTestId("despensa-franja"); await visible(f); await p.waitForFunction(() => typeof window.mcDespensa === "function", null, { timeout: 12000 }); return txt(f); });
  await mira("calendario", async () => { await pest("gastos"); await p.locator('.page-scroll-host .gx-root [role="tab"][data-gx-tab="subs"]').click({ timeout: 8000 }); const cal = p.locator('.page-scroll-host [data-testid="sub-cal"]');
    if (/330|331|399/.test(v0)) { const ro = p.locator(".page-scroll-host .gx-root"), n = ro.getByText("Netflix", { exact: true }); await visible(n); await n.first().click(); await p.waitForTimeout(1500); const f = await p.evaluate(() => [...document.querySelectorAll("[data-sheet],.tabsheet,.sheet")].filter((x) => x.getClientRects().length).map((x) => x.innerText).join(" ").replace(/\s+/g, " ").slice(0, 160)); await p.screenshot({ path: `${sale}/${pre}-calendario-ficha.png` }); await p.goBack().catch(() => {}); await p.waitForTimeout(1200); if (!f) throw new Error("la ficha de Netflix no se abre"); return "lista de suscripciones (esta versión no trae calendario) || ficha: " + f; }
    await visible(cal); const l = p.locator('.page-scroll-host [data-testid="sub-lista"]'); const antes = await txt(l);
    if (!/Netflix/.test(await l.first().innerText())) throw new Error("no sale Netflix: " + antes); const mes = await l.first().innerText(); await cal.locator('[data-f="-1"]').first().click(); await p.waitForTimeout(1200); if ((await l.first().innerText()) === mes) throw new Error("la flecha del mes no hace nada"); await cal.locator('[data-f="1"]').first().click(); await p.waitForTimeout(900);
    await l.locator('[data-testid="sub-fila"]').filter({ hasText: "Netflix" }).first().click(); const fi = p.locator('[data-sheet="sub-ficha"],[data-sheet="sub-info"]'); await visible(fi, 6000); const q = await txt(fi); await p.goBack().catch(() => {}); await p.waitForTimeout(1200); if (await fi.count()) throw new Error("la ficha no se cierra"); return antes + " || ficha: " + q; });
  await mira("compartido", async () => { await pest("cartera"); await p.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-shared"))); await visible(p.getByText("Hogar y gastos compartidos")); await p.waitForTimeout(2500); const q = await p.evaluate(() => document.body.innerText.includes("Cargando")); const n = await p.locator("button:visible").allInnerTexts(); return "botones: " + n.filter((x) => /grupo|hogar|unir|crear|código/i.test(x)).join(" | ").slice(0, 160) + (q ? " (cargando)" : ""); }); await vuelve();
  await mira("privacidad", async () => { await ajuste("st_privacy"); const h = titulo("Privacidad"); await visible(h); const l = await p.evaluate(() => t("pv_s4").toString().slice(0, 30)); const b = p.getByText(l).first(); await b.scrollIntoViewIfNeeded({ timeout: 5000 }); return "hasta el final: " + l; }); await vuelve();
  await mira("sugerencias", async () => { await ajuste("st_feedback"); const c = p.locator("textarea:visible").first(); await visible(c); const b = p.locator("button.btn-primary:visible").filter({ hasText: "💬" }).first(); const d0 = await b.isDisabled(); await c.fill("prueba inventada"); const d1 = await b.isDisabled(); await c.fill(""); if (!d0 || d1) throw new Error("el botón no responde al texto"); return "el botón se enciende al escribir"; }); await vuelve();
  await mira("copias", async () => { await ajuste("bk_auto_title"); await visible(titulo("Copia")); const b = p.getByRole("button", { name: "Ver", exact: true }); const v = await p.evaluate(() => t("bk_view")); const bb = p.locator("button:visible").filter({ hasText: v }).first(); await visible(bb); await bb.click(); const pr = p.locator(".bk-preview .bk-counts"); await visible(pr); const q = await txt(pr); await p.locator(".bk-preview .bk-close").evaluate((b) => b.click()); return q; }); await vuelve();
  await mira("tour", async () => { await ajuste("v4_set_tour"); const w = p.locator(".tour-wrap"); await visible(w); const t1 = await txt(p.locator(".tour-txt")); await p.waitForTimeout(700); await p.locator(".tour-btns button").last().click(); await p.waitForTimeout(1500); const t2 = await txt(p.locator(".tour-txt")); if (t1 === t2) throw new Error("no avanza"); const c = p.locator(".tour-skip"); if (await c.count()) await c.first().click(); else await p.locator(".tour-btns button").first().click(); await w.waitFor({ state: "detached", timeout: 6000 }); return t1.slice(0, 60) + " → " + t2.slice(0, 60); });
  await vuelve();
  if (o.copias && !o.copias.ok) { await mira("copias2", async () => { await ajuste("bk_auto_title"); await visible(p.locator("button:visible").filter({ hasText: await p.evaluate(() => t("bk_view")) }).first()); return "abre al segundo intento"; }); await vuelve(); }
  return o; }

const R = { salto: de + " → " + a, modo, control, hora: new Date().toLocaleTimeString("es-ES") };
try {
  /* 1. La version vieja, asentada: cartera en el movil y en la nube, con sesion. */
  let p = await ctx.newPage(); await p.goto(url + "manifest.json"); await p.evaluate(([e, x]) => { localStorage.setItem("micartera_v3", JSON.stringify(e)); localStorage.setItem("micartera_v3_exp", JSON.stringify(x)); for (const k of ["dash", "metas", "gastos", "fijos", "inv"]) localStorage.setItem("_coach_" + k, "1"); localStorage.setItem("_mr2026-12", "1"); }, [estado, mov]); await p.close();
  p = await abre(); const filas = await p.evaluate((u) => JSON.parse(localStorage.getItem("micartera_v3_exp")).map((e) => ({ id: e.id, user_id: u, fecha: e.date, importe: e.amount, comercio: e.merchant, cat: e.category, source: expenseSourceForCloud(e), no_card: !!e.noCard, nota: null, nota_edit: false, importe_orig: null, divisa: null, ob_name: null, created_at: e.date })), YO.id); nube.tablas.expenses = filas;
  const ref = await p.evaluate(() => new URL(CONFIG.SUPABASE_URL).hostname.split(".")[0]); const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"), exp = Math.floor(Date.now() / 1000) + 864000;
  await p.evaluate(([k, v]) => localStorage.setItem(k, v), [`sb-${ref}-auth-token`, JSON.stringify({ access_token: b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: YO.id, exp, role: "authenticated", email: YO.email }) + ".x", token_type: "bearer", expires_in: 864000, expires_at: exp, refresh_token: "r-" + YO.id, user: { id: YO.id, aud: "authenticated", role: "authenticated", email: YO.email, email_confirmed_at: "2026-09-26T10:00:00Z", app_metadata: { provider: "email" }, user_metadata: {}, identities: [], created_at: "2026-09-26T10:00:00Z" } })]);
  await p.reload(); await lista(p); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 }); await p.waitForTimeout(6000); await quieta(); await p.close();
  p = await abre(modo === "app" ? "index.html" : ""); await p.waitForTimeout(6000); if (modo === "sincopia") { await p.goto(url + "index.html"); await lista(p); await p.waitForTimeout(3000); await p.goto(url); await lista(p); await p.waitForTimeout(3000); }
  R.asentada = await quieta(); R.antes = { version: await ver(p), nube: enNube(), inicio: (await p.locator(".page-scroll-host").first().innerText()).replace(/\s+/g, " ").slice(0, 300) }; const A = await foto(p); R.antes.movs = A.x.length;
  /* 2. Sale la nueva y la red cae a medias. */
  const d1 = pet.length, e1 = esc.length; s.raiz = D(a); s.dadas = []; s.cortadas = []; const aqui = modo === "app" ? "index.html" : "";
  if (modo === "index" || modo === "app") { let ya = false; s.corta = (r) => { if (ya) return true; if (r === "/index.html") { ya = true; s.nube = false; return false; } return r === "/sw.js"; }; await p.goto(url + aqui).catch(() => {}); await espera(6000); }
  if (modo === "sincopia") { let n = 0; s.corta = (r) => !(r === "/index.html" && n < 2 && ++n); s.nube = false; await p.goto(url); await espera(3500); await p.goto(url + "index.html"); await espera(4500); R.portadasServidas = n; }
  if (modo === "trozos") { s.corta = (r) => r === "/sw.js"; await p.reload(); await espera(5000); await p.evaluate(() => Promise.all(["copias.js", "despensa.js"].map((x) => fetch("./" + x).then((r) => r.text())))); await espera(1500); }
  if (modo === "instala") { let n = 0; s.corta = (r) => (r === "/sw.js" ? false : /^\/(copias|despensa|compartir-datos)\.js$/.test(r)); await p.reload(); await espera(9000); }
  if (modo === "limpio") { await p.reload(); await espera(9000); }
  if (modo !== "limpio") { s.corta = () => true; s.nube = false; await espera(1500); }
  R.trasCorte = { version: await ver(p).catch((e) => String(e).slice(0, 80)), sw: await sw(p).catch(() => "?"), portadas: await portadas(p).catch(() => "?"), dadas: s.dadas.length, dadasJs: s.dadas.filter((x) => /\.js$|html$/.test(x)), cortadas: [...new Set(s.cortadas)].length, ...cuenta(d1, e1), comp: (({ igual, restoIgual }) => ({ igual, restoIgual }))(compara(A, await foto(p))) };
  const nubeAntes = enNube(); await p.close(); await espera(2500);
  /* 3. PRIMERA APERTURA, CON RED. */
  s.corta = () => false; s.nube = true; const d2 = pet.length, e2 = esc.length; fallos.length = 0; R.reglas = "";
  p = await abre(aqui); const P = (R.primera = { version: await ver(p), mezcla: await mezcla(p) });
  if (control === "apunta") { await p.locator(".botnav-fab").click(); await p.locator(".v4-sheet").waitFor(); await p.waitForTimeout(700); await p.locator(".v4-keys button").filter({ hasText: /^7$/ }).first().click(); const g = p.locator(".v4-sheet button.btn-primary:visible, .v4-sheet button:visible").filter({ hasText: /Guardar|Apuntar|Añadir/ }).last(); await g.click({ timeout: 5000 }).catch((e) => { R.apuntaErr = String(e).slice(0, 200); }); await p.waitForTimeout(3000); await p.screenshot({ path: sale + "/control-apunta.png" }); }
  if (control === "calla") { await p.evaluate(() => { const x = JSON.parse(localStorage.getItem("micartera_v3_exp")); x[5].amount = Math.round(x[5].amount * 100 + 1) / 100; localStorage.setItem("micartera_v3_exp", JSON.stringify(x)); }); }
  if (control === "rapido") { // Copias nada mas abrir, antes de que la app refresque sus trozos en reposo
    const fila = () => p.evaluate(() => { window.dispatchEvent(new CustomEvent("mc-open-settings")); return new Promise((k) => setTimeout(() => { const x = t("bk_auto_title").trim(), b = [...document.querySelectorAll(".settings-push.open button.set-row")].find((b) => (b.querySelector(".sr-lb") || b).textContent.trim() === x); if (b) b.click(); k(!!b); }, 700)); });
    P.rapido = []; for (let i = 0; i < 2; i++) { const f = await fila(), ok = await visible(p.locator("button:visible").filter({ hasText: await p.evaluate(() => t("bk_view")) }).first(), 10000).then(() => true, () => false); P.rapido.push({ fila: f, abre: ok, avisos: await p.evaluate(() => window.__avisos.splice(0)) }); if (ok) break; }
    for (let i = 0; i < 5; i++) { if (!(await p.evaluate(() => { const b = [...document.querySelectorAll('.sub-push-h .back,.settings-push.open .back')].filter((x) => x.getClientRects().length).pop(); if (b) b.click(); return !!b; }))) break; await p.waitForTimeout(600); } }
  await p.waitForTimeout(8000); P.asentada = await quieta(4000, 30000); P.sw = await sw(p); P.portadas = await portadas(p); P.navs = navs;
  P.inicio = (await p.locator(".page-scroll-host").first().innerText()).replace(/\s+/g, " ").slice(0, 300); P.datos = compara(A, await foto(p)); P.cuentaQuieta = cuenta(d2, e2); await p.screenshot({ path: sale + "/primera-inicio.png" });
  P.pantallas = await pantallas(p, "p1"); await p.waitForTimeout(2500); await quieta(3000, 20000);
  const B = await foto(p); P.datosTras = compara(A, B); P.cuenta = cuenta(d2, e2); P.nubeIgual = canon(nubeAntes) === canon(enNube()); P.nube = [nubeAntes, enNube()]; P.sesion = { misma: A.sesion === B.sesion && !!B.sesion, laApp: await p.evaluate(async () => { const s = await cloud.session(); return s && s.user && s.user.id; }) }; P.versionFinal = await ver(p); P.navsFinal = navs; P.fallos = fallos.slice(); P.clavesNuevas = B.claves.filter((k) => !A.claves.includes(k)); P.clavesMenos = A.claves.filter((k) => !B.claves.includes(k));
  /* 4. Lo que SI escribe, a proposito: la misma sonda tiene que verlo, y la pantalla no puede decir que guardo si no guardo. */
  const d3 = pet.length, e3 = esc.length; await p.evaluate(() => { window.__avisos.length = 0; window.dispatchEvent(new CustomEvent("mc-open-settings")); }); await visible(p.locator(".settings-push.open")); await p.evaluate(() => { const x = t("st_feedback").trim(); [...document.querySelectorAll(".settings-push.open button.set-row")].find((b) => (b.querySelector(".sr-lb") || b).textContent.trim() === x).click(); });
  await p.locator("textarea:visible").first().fill("sugerencia inventada de prueba"); await p.locator("button.btn-primary:visible").filter({ hasText: "💬" }).first().click(); await p.waitForTimeout(5000);
  R.pedida = { avisos: await p.evaluate(() => window.__avisos.slice()), llego: (nube.tablas.app_events || []).filter((x) => x.kind === "feedback" && /sugerencia inventada/.test(x.message)).length, ...cuenta(d3, e3), histIgual: compara(A, await foto(p)).igual };
  { const v = async () => { for (let i = 0; i < 6; i++) { if (!(await p.evaluate(() => { const b = [...document.querySelectorAll('.sub-push-h .back,.settings-push.open .back,.settings-push.open [data-act="back"]')].filter((x) => x.getClientRects().length).pop(); if (b) b.click(); return !!b; }))) break; await p.waitForTimeout(600); } }; await v();
    const d5 = pet.length, e5 = esc.length; await p.evaluate(() => { window.__avisos.length = 0; }); await p.locator('.botnav-tab[data-tour="inicio"]').evaluate((b) => b.click()); await p.waitForTimeout(900); const f = p.getByTestId("despensa-franja").first(); let err = ""; try { await visible(f, 6000); await f.locator("button").first().click({ timeout: 6000 }); await p.waitForTimeout(7000); } catch (e) { err = String(e).split("\n")[0]; }
    await p.screenshot({ path: sale + "/usa-despensa.png" }); await quieta(3000, 15000); const F = await foto(p), n = (nube.tablas.app_state || [])[0]; R.despensaUsada = { err, avisos: await p.evaluate(() => window.__avisos.slice()), enMovil: (F.e.reservaLog || []).length, enNube: n && (n.data.reservaLog || []).length, histIgual: compara(A, F).igual, ...cuenta(d5, e5) }; }
  await p.close(); await espera(2500);
  /* 5. Segunda apertura, solo de referencia. */
  const d4 = pet.length, e4 = esc.length; p = await abre(aqui); await p.waitForTimeout(6000); await quieta(3000, 15000); const C = compara(A, await foto(p)); let cop = "no abre"; await p.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-settings"))); await visible(p.locator(".settings-push.open")).catch(() => {}); await p.evaluate(() => { const x = t("bk_auto_title").trim(), b = [...document.querySelectorAll(".settings-push.open button.set-row")].find((b) => (b.querySelector(".sr-lb") || b).textContent.trim() === x); if (b) b.click(); }); await visible(p.locator("button:visible").filter({ hasText: await p.evaluate(() => t("bk_view")) }).first()).then(() => { cop = "abre"; }, () => {});
  R.segunda = { copias: cop, version: await ver(p), mezcla: await mezcla(p), sw: await sw(p), igual: C.igual, resto: C.resto, ...cuenta(d4, e4) }; await p.close();
  const mal = []; if (!P.datos.igual || !P.datosTras.igual) mal.push("histórico"); if (!P.datosTras.restoIgual || !P.datos.restoIgual) mal.push("cuentas/límite/metas/recibos"); if (P.cuenta.escrituras.length) mal.push("escribe en la nube"); if (P.cuenta.historicoCambia) mal.push("reescribe el histórico"); if (!P.nubeIgual) mal.push("la nube cambia"); if (!P.sesion.misma || P.sesion.laApp !== YO.id) mal.push("sesión"); for (const [n, x] of Object.entries(P.pantallas)) if (!x.ok) mal.push("pantalla " + n); if (P.fallos.length) mal.push("errores JS"); if (P.rapido && !P.rapido.some((x) => x.abre)) mal.push("Copias nada más abrir"); if (!R.antes.movs || R.antes.movs < 60 || A.x.length !== mov.length) mal.push("banco: movimientos de partida"); if (!R.asentada) mal.push("banco: no se asentó");
  if (R.pedida.llego !== 1) mal.push("sugerencia"); if (R.despensaUsada.err || !R.despensaUsada.enMovil || !R.despensaUsada.enNube || !R.despensaUsada.histIgual) mal.push("usar la despensa"); if (!R.segunda.igual || !Object.values(R.segunda.resto).every((x) => x === "igual")) mal.push("segunda apertura"); R.mal = mal; if (mal.length) process.exitCode = 1;
} catch (e) { R.error = String(e.stack || e).slice(0, 700); process.exitCode = 2; }
R.fuera = [...new Set(nube.fuera)].map((u) => new URL(u).hostname).filter((x, i, z) => z.indexOf(x) === i); fs.writeFileSync(`${sale}/r.json`, JSON.stringify(R, null, 1)); console.log(JSON.stringify(R, null, 1));
await ctx.close(); srv.closeAllConnections(); srv.close(); try { fs.rmSync(perfil, { recursive: true, force: true }); } catch (e) {}
