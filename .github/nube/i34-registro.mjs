// Lo hace la JUNTA de la versión que lleve f34. Uso, dentro del árbol: node i34-registro.mjs
// Añade al final de cada alcance de scripts/beta-sources.json las funciones nuevas de las que ya depende, y el
// cierre a la línea que fija el alcance en tests/auth-disposal.test.mjs. Repetirlo no añade nada dos veces.
import fs from "node:fs";
const C = "src/modules/00-core.js", D = new Set(["VERSION_MARGEN_MS", "_haySesion"]);
const V = ["versionesDeGasto", "aplicaVersiones", "subeVersion", "VERSION_MARGEN_MS"], L = ["lapidaLevanta"], S = ["mcSesionVista", "_haySesion"], P = ["mcPideEntrar", "mcSesionGuardada", "_haySesion"];
const falta = [];
const da = (n, ids) => ids.split(" ").forEach((id) => falta.push([id, n]));
da([...V, ...L], "fin05-widget-reentrada fin05-pago-cerrada widget-app-cerrada inc-3009-nomina-anticipada inc-2909-03-retirada inc-2909-01-widget-periodo widget-pago-app-cerrada widget-ciclo-puente tr-iguales-ordinal compras-identicas-ids plan-dos-moviles");
da(V, "feature-0310-01-movilidad recibo-cargo-en-gastos tr-empareja-sin-preguntar gastos-renombrar-otro-banco");
da(S, "inc-0710-auth-disposal");
da(P, "bancos-sin-hueco bancos-acuse-reconexion myinvestor-contador-a-cero dinero-238 beta-243 beta-245 beta-246 beta-248");
da([...V, ...L, ...P, ...S], "recibos-cifra-cuadra cartera-sin-lagazo");
da([...V, ...L, ...S], "sync-dos-moviles");
da([...V, ...L, ...P], "beta-247");
const f = "scripts/beta-sources.json", raw = fs.readFileSync(f, "utf8"), nl = raw.includes("\r\n") ? "\r\n" : "\n", reg = JSON.parse(raw);
let n = 0;
for (const [id, nombres] of falta) {
  if (!reg[id]) { console.log("ya no está " + id); continue; }
  for (const x of new Set(nombres)) { const k = D.has(x) ? "data" : "function"; if (!reg[id].web.some((w) => w.file === C && w[k] === x)) { reg[id].web.push({ file: C, [k]: x }); n++; } }
}
fs.writeFileSync(f, JSON.stringify(reg, null, 2).replace(/\n/g, nl) + (/\n$/.test(raw) ? nl : ""));
const t = "tests/auth-disposal.test.mjs", a = fs.readFileSync(t, "utf8"), v = "...otraCuentaS26d)}", nuevo = "...otraCuentaS26d,...de26('src/modules/00-core.js','function','mcSesionVista'),...de26('src/modules/00-core.js','data','_haySesion'))}";
if (!a.includes(nuevo)) { if (a.split(v).length !== 2) throw Error("auth-disposal: la línea que fija el alcance ha cambiado"); fs.writeFileSync(t, a.replace(v, () => nuevo)); }
console.log("añadidas " + n);
// Los recuentos del cierre de auth y la huella del registro entero, que se fijan a mano en auth-disposal-fit.
{ const g = "tests/auth-disposal-fit.test.mjs"; let b = fs.readFileSync(g, "utf8");
  if (n) { const cambia = (x, y) => { if (b.split(x).length !== 2) throw Error("auth-disposal-fit: " + x + " ha cambiado; subir a mano el recuento en uno"); b = b.replace(x, () => y); };
    const { createHash } = await import("node:crypto"), h = (o) => createHash("sha256").update(JSON.stringify(o)).digest("hex");
    cambia("assert.equal(fns,118,'", "assert.equal(fns,119,'mcSesionVista (f34: la franja de «sesión cerrada»), "); cambia("assert.equal(data,45,'", "assert.equal(data,46,'_haySesion (f34), ");
    fs.writeFileSync(g, b); const vieja = h(JSON.parse(raw)), nueva = h(reg);
    for (const x of fs.readdirSync("tests").filter((y) => y.endsWith(".mjs"))) { const q = "tests/" + x, c = fs.readFileSync(q, "utf8"); if (c.includes(vieja)) { fs.writeFileSync(q, c.replaceAll(vieja, nueva)); console.log("huella al día en " + q); } } } }
