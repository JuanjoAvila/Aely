/* SPEC=node: unitarias asociadas y paquete fijo, sobre la pagina legible. SPEC=mutantes: el e2e nuevo sobre la 337 (rojo) y con una regla rota cada vez. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process"; import { pathToFileURL } from "node:url";
const SAL = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(SAL, { recursive: true });
const T = process.env.RUNNER_TEMP, guarda = path.join(T, "sal"); fs.mkdirSync(guarda, { recursive: true });
const apunta = l => { console.log(l); fs.appendFileSync(path.join(guarda, "salida.txt"), l + "\n"); };
const fin = c => { fs.copyFileSync(T + "/min.html", "public/index.html"); fs.mkdirSync(SAL, { recursive: true }); for (const f of fs.readdirSync(guarda)) fs.copyFileSync(path.join(guarda, f), path.join(SAL, f)); process.exit(c); };
const mal = [];
if (process.env.SPEC === "node") {
  fs.copyFileSync(T + "/legible/index.html", "public/index.html");
  const txt = fs.readFileSync("scripts/run-tests.mjs", "utf8"), m = await import(pathToFileURL(path.resolve("scripts/beta-rapida.mjs")).href);
  const noms = [...new Set(["bancos-no-renovado", ..."banco-solo-ficha bank-callback-msg bank-connect-once bank-download-incomplete bank-rate-client bank-sync-acuse datos-delegados-cliente quitar-banco-y-pendiente ronda-e2-nucleo subida-ob sync-manual-un-aviso f10-actualizar-en-curso logs-privacidad ios-nativa seg-e2-h i18n-keys relevant-tests docs-frescura beta-rapida expense-note auth-disposal-fit beta-sources presupuesto-rendimiento".split(" "), ...m.PAQUETE_FIJO.node])].filter((x) => x !== "docs-frescura" && x !== "beta-sources"); // la version la sube quien publica; beta-sources va aparte, en trozos (nube-bs.py)
  const cmd = x => { const r = txt.match(new RegExp('\\["' + x + '",\\s*\\["node",\\s*([^\\]]+)\\]')); if (r) return JSON.parse("[" + r[1] + "]"); const f = "tests/" + x + ".test.mjs"; return fs.existsSync(f) ? [f] : null; };
  for (const x of noms) { const a = cmd(x); if (!a) { mal.push(x); apunta(x + " NO EXISTE"); continue; }
    const r = spawnSync("node", a, { encoding: "utf8", maxBuffer: 1 << 28, timeout: 9 * 60000, env: { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" } });
    apunta(x + " EXIT " + r.status); if (r.status !== 0) { mal.push(x); fs.writeFileSync(path.join(guarda, "rojo-" + x + ".txt"), r.stdout + r.stderr); console.log((r.stdout + r.stderr).slice(-3000)); } }
  apunta("NODE " + noms.length + "; rojos: " + (mal.join(",") || "ninguno")); fin(mal.length ? 1 : 0);
}
/* SPEC=idiomas: el service worker y los idiomas de la version anterior con la pagina nueva, cortando la red entre medias. */
if (process.env.SPEC === "idiomas") {
  const http = await import("node:http"), { chromium, expect } = await import("@playwright/test"), { seedLoggedInDashboard } = await import(pathToFileURL(path.resolve("e2e/fixtures.mjs")).href);
  const PAG = { nueva: path.resolve("public") }, TIPO = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", json: "application/json; charset=utf-8", css: "text/css", webp: "image/webp", png: "image/png", svg: "image/svg+xml", woff2: "font/woff2" };
  for (const [n, sha] of [["330", "ffed72100"], ["337", "eafaae5f9"]]) { const d = path.join(T, "p" + n);
    const r = spawnSync("bash", ["-c", `git clone -q --shared --no-checkout . ${d} && cd ${d} && git checkout -q $(git -C ${process.cwd()} rev-parse ${sha}) && ln -s ${process.cwd()}/node_modules node_modules && node scripts/build-app.mjs && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs`], { encoding: "utf8" });
    if (r.status) { apunta("NO SE PREPARA la " + n + r.stderr.slice(-800)); fin(3); } PAG[n] = d + "/public"; }
  let sirve = "330", corta = null;
  http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://localhost").pathname); if (corta && corta(p)) return q.destroy();
    const f = path.resolve(PAG[sirve], p.slice(1) || "index.html"); if (!f.startsWith(PAG[sirve]) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end("404"); }
    r.writeHead(200, { "content-type": TIPO[path.extname(f).slice(1)] || "application/octet-stream", "cache-control": "no-store" }); r.end(fs.readFileSync(f)); }).listen(4400, "localhost");
  const APP = "http://localhost:4400/", en = d => new Date(Date.now() + d * 86400000).toISOString(), VU = en(30), nav = await chromium.launch();
  const TX = { es: ["No se pudo conectar el banco", "se quedó a medio conectar", "No se ha renovado. Sigue funcionando hasta el día ", "se ha desconectado"], en: ["Couldn't connect the bank", "was left half-connected", "Not renewed. It keeps working until ", "was disconnected"], ca: ["No s'ha pogut connectar el banc", "es va quedar a mig connectar", "No s'ha renovat. Continua funcionant fins al dia ", "s'ha desconnectat"] };
  const abre = async (c, lang, cortado, url = "") => { const p = await c.newPage();
    await seedLoggedInDashboard(p, { __cloudRows: { bank_links: [{ aspsp_name: "CaixaBank", aspsp_country: "ES", status: cortado ? "pending" : "active", valid_until: cortado ? en(90) : VU, last_sync: en(-0.1), accounts: [{ uid: "c1", iban: "ES01" }] }] }, hasBankLink: true, obAccounts: [], bankTx: [],
      bankIssues: cortado ? [{ aspsp: "CaixaBank", ent: "caixabank", kind: "pending", corto: true }] : [], accounts: [{ id: "cx", ent: "caixabank", name: "Cuenta", value: 900, cur: "EUR", bankIban: "ES01", bankUid: "c1" }], settings: { autoPrices: false, lang } });
    await p.addInitScript(m => { window.__avisos = []; new MutationObserver(() => document.querySelectorAll(".toast").forEach(e => { if (window.__avisos.at(-1) !== e.textContent) window.__avisos.push(e.textContent); })).observe(document, { childList: true, subtree: true, characterData: true }); localStorage.setItem("mc_bk_renueva", JSON.stringify(m)); }, { i: "a", n: "CaixaBank", u: "e2e-user", v: VU, t: Date.now() - 60000, r: 1, x: 1 });
    await p.goto(APP + url); await p.waitForFunction(() => !document.getElementById("mc-load") && document.querySelector(".botnav"), null, { timeout: 60000 }); return p; };
  const nueva = p => p.evaluate(() => typeof bankNoRenovado === "function"), sabe = p => p.evaluate(() => t("bk_noren") !== "bk_noren"), avisos = p => p.evaluate(() => window.__avisos.join("|"));
  const crudas = async p => ((await p.locator("body").innerText()) + " " + await avisos(p)).match(/\b(bk|bank|g|mb)_[a-z][a-z0-9_]+\b/g) || [];
  const cartera = async p => { await p.evaluate(() => document.querySelector('.botnav-tab[data-tour="cartera"]').click()); await p.waitForTimeout(1500); };
  for (const base of ["330", "337"]) for (const lang of ["es", "en", "ca"]) for (const cortado of [false, true]) {
    const n = `${base} -> nueva, ${lang}, ${cortado ? "cortado" : "vivo"}`, c = await nav.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Europe/Madrid" }), x = TX[lang]; let p;
    try { sirve = base; corta = null; p = await abre(c, lang, cortado); expect(await nueva(p)).toBe(false);
      await expect.poll(() => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active); }), { timeout: 60000 }).toBe(true); await p.waitForTimeout(2500); await p.close();
      p = await abre(c, lang, cortado, "?bank=error&msg=error"); await p.waitForTimeout(2500); const antes = await avisos(p); await cartera(p); const filaAntes = (await p.locator(".v4-bank-issues").allInnerTexts()).join(); await p.close();
      sirve = "nueva"; corta = y => !/^\/(index\.html|[\w.-]+\.js)?$/.test(y) || y === "/sw.js"; p = await abre(c, lang, cortado); await p.waitForTimeout(5000); await p.close(); corta = () => true;
      p = await abre(c, lang, cortado, "?bank=error&msg=error"); expect(await nueva(p), "la pagina nueva").toBe(true); expect(await sabe(p), "idiomas de antes").toBe(false); await p.waitForTimeout(4500);
      const av = await avisos(p); expect(av).toContain(x[0]); await cartera(p); const fila = (await p.locator(".v4-bank-issues").allInnerTexts()).join(); expect(await crudas(p)).toEqual([]);
      if (cortado) expect(fila).toContain(x[1]); expect(fila, "Cartera como en la " + base).toBe(filaAntes); expect(antes).toContain(x[0]); await p.screenshot({ path: path.join(guarda, `idiomas-${base}-${lang}-${cortado ? "cortado" : "vivo"}.png`) }); await p.close();
      corta = null; p = await abre(c, lang, cortado); await p.waitForTimeout(6000); await p.close(); p = await abre(c, lang, cortado, "?bank=error&msg=error"); expect(await sabe(p), "con red, los suyos").toBe(true); await p.waitForTimeout(2000);
      if (!cortado) expect(await avisos(p)).toContain(x[2]); await cartera(p); expect((await p.locator(".v4-bank-issues").allInnerTexts()).join()).toContain(cortado ? x[3] : x[2]); expect(await crudas(p)).toEqual([]);
      apunta("PASA " + n + " · sin red: «" + av + "» · Cartera: «" + fila.replace(/\n/g, " ").slice(0, 80) + "»");
    } catch (e) { mal.push(n); apunta("FALLA " + n + ": " + String(e.message).slice(0, 500)); if (p && !p.isClosed()) await p.screenshot({ path: path.join(guarda, "FALLA-" + n.replace(/\W+/g, "-") + ".png") }).catch(() => {}); }
    await c.close(); }
  await nav.close(); apunta("IDIOMAS 12; fallan: " + (mal.join(" / ") || "ninguno")); fin(mal.length ? 1 : 0);
}
const prueba = () => { const r = spawnSync("npx", ["playwright", "test", "e2e/bancos-no-renovado.spec.mjs", "--project=chromium", "--workers=2", "--retries=0", "--reporter=list"], { encoding: "utf8", maxBuffer: 1 << 28 });
  return { s: r.status, caen: [...new Set([...(r.stdout + r.stderr).matchAll(/^\s+(?:x|✘)\s+\d+ .*?› (?!.*›)(.*)$/gm)].map(z => z[1].slice(0, 60)))], cola: r.stdout.slice(-1500) }; };
fs.writeFileSync("public/index.html", spawnSync("git", ["show", "eafaae5f9:public/index.html"], { encoding: "buffer", maxBuffer: 1 << 28 }).stdout);
let r = prueba(); apunta("ROJO sobre 4.26.337: EXIT " + r.s + " · " + r.caen.join(" / ")); if (r.s !== 1) mal.push("337");
const M = [
  ["al volver no mira", "02-ui-shared.js", 'if(document.visibilityState==="visible"&&renueva()) lee();', ""],
  ["vale la fila de antes del intento", "08-motor-bank.js", "if(!(leido>=(p.f||p.t+BANK_RENUEVA_PIDE))) return null;", ""],
  ["Cartera no lo pinta", "02-ui-shared.js", "if(noren) issues.unshift(", "if(false) issues.unshift("],
  ["dos filas del mismo banco", "02-ui-shared.js", "return !noren||x.aspsp!==noren.aspsp_name;", "return true;"],
  ["cortado como a medias", "02-ui-shared.js", 'tf(corto?"bk_issue_corto":pend', "tf(pend"],
  ["no se apunta al salir", "00-core.js", "id=bankRenuevaSale(f.r, aspsp_name, Date.now(), f.u); ", ""],
  ["la vuelta con error no lo mira", "11-app-main.js", 'falloBanco(bankCallbackErrorToast(params.get("msg")||""));', 'showToast(bankCallbackErrorToast(params.get("msg")||""));'],
  ["Mis bancos sin Reconectar", "10-app-components.js", "(st.dead||st.noAcct||st.pending) && React", "(st.dead||st.noAcct) && React"],
  ["ficha sin Reconectar", "10-app-components.js", "(roto||st.soon||st.pending) && React", "(roto||st.soon) && React"],
  ["ficha con fecha falsa", "10-app-components.js", "st.dias!=null && !st.pending && React", "st.dias!=null && React"],
  ["frase recortada", "../shell.html", "-webkit-line-clamp:none;", ""],
  ["espera del aviso, sin fin", "08-motor-bank.js", "now-p.t:-1", "0:-1"],
  ["la confirmacion no dice que banco", "11-app-main.js", "bancoConectado(d.aspsp_name)", "bancoConectado()"],
  ["Cartera no mira de quien es la fila", "02-ui-shared.js", "links.t,links.u)", "links.t)"],
  ["con dos salidas se acusa igual", "08-motor-bank.js", "!!(p&&p.x) && !(now-p.d<BANK_RENUEVA_DURA)", "!!(p&&p.x)"],
];
const construye = () => spawnSync("node", ["scripts/build-app.mjs"], { encoding: "utf8" });
const mitad = process.env.SPEC === "mutantes-b" ? 1 : 0, SOLO = M.filter((m, i) => i % 2 === mitad).map(m => m[0]);
for (const [n, f, a, b] of M.filter(m => SOLO.includes(m[0]))) { const p = "src/modules/" + f, o = fs.readFileSync(p, "utf8"); if (o.split(a).length !== 2) { mal.push(n); apunta(n + ": ANCLA " + (o.split(a).length - 1)); continue; }
  fs.writeFileSync(p, o.replace(a, () => b)); const c = construye(); r = c.status ? { s: "build " + c.status, caen: [] } : prueba(); fs.writeFileSync(p, o);
  apunta((r.s === 1 ? "CAE  " : "VIVE ") + n + ": EXIT " + r.s + " · " + r.caen.join(" / ")); if (r.s !== 1) mal.push(n); }
construye(); r = prueba(); apunta("LIMPIO: EXIT " + r.s); if (r.s) { mal.push("limpio"); console.log(r.cola); }
apunta("MUTANTES " + SOLO.length + "; sin cazar: " + (mal.join(",") || "ninguno")); fin(mal.length ? 1 : 0);
