// Una apertura larga: la app migra, sube y asienta la cartera. Deja el perfil del movil y la nube listos para copiar.
import fs from "node:fs"; import { chromium, sirve, cartera, MOVIL, red, apk, YO, duerme } from "./comun.mjs";
export async function siembra(dir, sale, N, puerto) {
  process.env.PUERTO = puerto; const s = await sirve(dir), { state, cloud } = cartera(N);
  const c = await chromium.launchPersistentContext(sale + "/perfil", { ...MOVIL, serviceWorkers: "block", headless: true });
  const nube = { usuarios: new Map([[YO.email, YO]]), tablas: { expenses: cloud }, rpc: [], fuera: [] };
  await red(c, nube, "dev"); await c.addInitScript(apk);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"), exp = Math.floor(Date.now() / 1000) + 864e4;
  const user = { id: YO.id, aud: "authenticated", role: "authenticated", email: YO.email, email_confirmed_at: "2026-09-26T10:00:00Z", app_metadata: { provider: "email" }, user_metadata: {}, identities: [], created_at: "2026-09-26T10:00:00Z" };
  const ses = { access_token: b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: YO.id, exp, role: "authenticated", email: YO.email }) + ".x", token_type: "bearer", expires_in: 864e4, expires_at: exp, refresh_token: "r-" + YO.id, user };
  const p = c.pages()[0], errores = []; p.on("pageerror", (e) => errores.push(e.message));
  await p.route("**/siembra.html", (r) => r.fulfill({ contentType: "text/html", body: "<title>x</title>" })); await p.goto(s.url + "siembra.html");
  await p.evaluate(({ state, ses }) => { const { expenses, ...resto } = state; localStorage.setItem("micartera_v3", JSON.stringify(resto)); localStorage.setItem("micartera_v3_exp", JSON.stringify(expenses));
    localStorage.setItem("sb-sfyfjagbnhbplrljpbvh-auth-token", JSON.stringify(ses)); localStorage.setItem("_seenVersion", "dev"); }, { state, ses });
  for (let i = 0; i < 2; i++) { await p.goto(s.url); await p.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 90000 }); await duerme(14000); }
  const d = await p.evaluate(() => ({ claves: Object.entries(localStorage).map(([k, v]) => k + ":" + v.length), txt: document.body.innerText.slice(0, 300) }));
  console.log("SEMILLA", JSON.stringify(d), "errores", errores.slice(0, 5), "nube", Object.entries(nube.tablas).map(([k, v]) => k + ":" + v.length).join(" "), "pedidas", JSON.stringify(nube.pedidas.reduce((a, x) => (a[x] = (a[x] || 0) + 1, a), {})), "fuera", [...new Set(nube.fuera)].slice(0, 8));
  fs.writeFileSync(sale + "/ls.json", JSON.stringify(await p.evaluate(() => ({ ...localStorage }))));
  await p.screenshot({ path: sale + "/semilla.png" });
  await c.close(); s.cierra(); fs.writeFileSync(sale + "/nube.json", JSON.stringify(nube.tablas)); 
}
