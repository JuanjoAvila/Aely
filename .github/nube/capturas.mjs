/* Las pruebas de Node de la beta rapida (asociadas + paquete fijo + las de la 335), sobre la pagina legible. SPEC = trozo k/n. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process"; import { pathToFileURL } from "node:url";
const SAL = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(SAL, { recursive: true });
/* SPEC=mutantes: un fallo a proposito cada vez; la prueba de esa regla tiene que ponerse roja, y verde sin el fallo. */
if (process.env.SPEC === "mutantes") {
  const T0 = process.env.RUNNER_TEMP, L = "src/lazy/calendario-logica.js", S = "src/lazy/calendario-subs.js", G = "src/modules/04-tab-gastos.js";
  const M = [
    ["la baja se sigue esperando", L, "baja:baja>-Infinity&&!(x.lastMs>baja)", "baja:false", "gastos-v5-subs", "ya no se espera"],
    ["no avisa de que vuelve", L, "vuelve:baja>-Infinity&&x.lastMs>baja", "vuelve:false", "gastos-v5-subs", "vuelve a cobrar"],
    ["lo descartado sale", L, "csDecididas(x,fuera).length", "false", "gastos-v5-subs", "sigue sin salir"],
    ["lo del recibo cuenta dos veces", L, "if(en.enlace.has(x)||", "if(", "gastos-v5-subs", "ya es un recibo"],
    ["vacia dice 0", S, '{n:null,ym:null,pre:""}', '{n:0,ym:null,pre:""}', "gastos-v5-secciones", "sin inventar un cero"],
    ["vacia no lo dice", S, 't("cs_vacia")', '""', "gastos-v5-ciclos", "baja de una secci"],
    ["una semana si y otra no", L, "if(n>0&&n%7===0)", "if(n>0&&n%14===0)", "gastos-suscripciones-deteccion", "la semanal sale"],
    ["anual en otro dia", S, 'if(x.per!=="semana"&&d) n.day=d;', "n.day=1;", "gastos-suscripciones-deteccion", "la anual se apunta"],
    ["sin guardar que es", S, "var desmarca=calSubsMarca(set,n.id,tipo);", "var desmarca=function(){};", "gastos-calendario-subs", "la apunta en Recibos"],
    ["nombre largo sin partir", S, "'.cs-nm{", "'.cs-nm{white-space:nowrap;", "gastos-suscripciones-movil", "acciones conservadas"],
    ["sin adelantar el montaje", G, "calModelo && React.createElement(window.CalendarioSubs", "calModelo && enSubs && React.createElement(window.CalendarioSubs", "rendimiento-tabs", "entrar por primera vez"],
  ];
  const out = [], di = l => { console.log(l); out.push(l); }; let malos = 0;
  const pasa = (t, g) => { const b = spawnSync("npm", ["run", "build"], { encoding: "utf8" }); if (b.status) return { e: -1, s: b.stdout + b.stderr };
    const r = spawnSync("npx", ["playwright", "test", "e2e/" + t + ".spec.mjs", "-g", g, "--project=chromium", "--workers=2", "--retries=0"], { encoding: "utf8", maxBuffer: 1 << 28 }), s = r.stdout + r.stderr;
    return { e: r.status, s, n: (s.match(/^\s*\d+ (passed|failed).*$/gm) || []).map(x => x.trim()).join(" ") }; };
  for (const [q, f, a, b, t, g] of M.filter(x => /^(una semana|nombre largo)/.test(x[0]))) { const o = fs.readFileSync(f, "utf8");
    if (o.split(a).length !== 2) { malos++; di("ANCLA " + q); continue; }
    const v = pasa(t, g); fs.writeFileSync(f, o.replace(a, () => b)); const r = pasa(t, g); fs.writeFileSync(f, o);
    const bien = v.e === 0 && /passed/.test(v.n) && r.e > 0 && /failed/.test(r.n); if (!bien) malos++;
    di((bien ? "BIEN " : "MAL  ") + q + " | " + t + " | sin fallo: " + v.n + " | con fallo: " + r.n); if (!bien) console.log(v.e ? v.s.slice(-2500) : r.s.slice(-2500)); }
  fs.copyFileSync(T0 + "/min.html", "public/index.html"); fs.mkdirSync(SAL, { recursive: true });
  di("MUTANTES 2; mal: " + malos); fs.writeFileSync(path.join(SAL, "salida.txt"), out.join("\n") + "\n"); process.exit(malos ? 1 : 0);
}
const [k, n] = process.env.SPEC.split("/").map(Number), T = process.env.RUNNER_TEMP;
const apunta = l => { console.log(l); fs.appendFileSync(path.join(SAL, "salida.txt"), l + "\n"); };
fs.copyFileSync(T + "/legible/index.html", "public/index.html");
const txt = fs.readFileSync("scripts/run-tests.mjs", "utf8"), m = await import(pathToFileURL(path.resolve("scripts/beta-rapida.mjs")).href);
const de = v => JSON.parse(fs.readFileSync("pruebas-beta/" + v + ".json", "utf8")).node;
const noms = [...new Set(["calendario-subs","suscripciones-deteccion","gastos-subs-ya-recibo",...m.PAQUETE_FIJO.node, ...de("4.26.337"), ...de("4.26.335"), ...("subida-repite goals-review-remates ci-rapida metas-pull-transport versiones-gasto dividendo-reinvertido limite-sugerido tr-emparejado-nogo2 tr-emparejado-revision gemelo-deuda gemelo-nombre-parecido-305 ob-sin-nombre-claves state-merge-3way recibos-bajas-y-union subida-ob fin04-commit fin04-plan-three-way fin10-absorption-scope fin11-absorption-pending fin15-book-preference fin15-pendiente-contabilizada fin17-confirmed-absorptions fin19-cross-bank-identity fin19-r2-identity fin19-r3-chain dobles-conteos-282 refund-polarity pull-sin-cambios retirada-bancaria hist-import-dup merge-expenses-cloud recibo-un-cargo-un-recibo recibos-book-rival ob-renombrar compras-identicas-ids enlace-otro-banco-231 recibos-t4-book-edit-state recibos-prueba-permanencia recibos-240-saldo recibos-237-dinero backup-snapshot recibos-tabla recibo-apuntado-a-mano sugerencia-apuntar apuntar-banco-reserva categoria-aprendida categorias-nuevas-794 taxonomia-completa gastos-recibo-sin-marca recibo-sin-marca-cache relevant-tests i18n-keys docs-frescura inicio-deps-ajustes budget-notis-deps recibo-invariante fixed-payment-state gemelos-incremental ob-iguales-ordinal ios-nativa auth-disposal auth-disposal-fit beta-rapida check-syntax notas-sin-duplicados release-notes-max memoria-espejo sync-memoria widget-coherente saldo-por-banco limite-sugerido presupuesto-servidor presupuesto-deudas-servidor saldos-sin-leer gastado-paridad").split(" ")])];
const cmd = x => { const r = txt.match(new RegExp('\\["' + x + '",\\s*\\["node",\\s*([^\\]]+)\\]')); if (r) return JSON.parse("[" + r[1] + "]"); const f = "tests/" + x + ".test.mjs"; return fs.existsSync(f) ? [f] : null; };
const mal = []; let hechas = 0;
for (const x of noms.filter((_, i) => i % n === k - 1)) { const a = cmd(x); hechas++;
  if (!a) { mal.push(x); apunta(x + " NO EXISTE"); continue; }
  const r = spawnSync("node", a, { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" } });
  apunta(x + " EXIT " + r.status); if (r.status !== 0) { mal.push(x); fs.writeFileSync(path.join(SAL, "rojo-" + x + ".txt"), r.stdout + r.stderr); console.log((r.stdout + r.stderr).slice(-3000)); } }
fs.copyFileSync(T + "/min.html", "public/index.html");
apunta("NODE " + k + "/" + n + ": " + hechas + " de " + noms.length + " ficheros; rojos: " + (mal.join(",") || "ninguno")); process.exit(mal.length ? 1 : 0);
