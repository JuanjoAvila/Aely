/* Sin docs-frescura: la rama no sube versión, la pone quien integra. */
/* Las pruebas de Node de la beta rapida (asociadas + paquete fijo + las de la 335), sobre la pagina legible. SPEC = trozo k/n. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process"; import { pathToFileURL } from "node:url";
const SAL = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(SAL, { recursive: true });
const [k, n] = process.env.SPEC.split("/").map(Number), T = process.env.RUNNER_TEMP;
const apunta = l => { console.log(l); fs.appendFileSync(path.join(SAL, "salida.txt"), l + "\n"); };
fs.copyFileSync(T + "/legible/index.html", "public/index.html");
const txt = fs.readFileSync("scripts/run-tests.mjs", "utf8"), m = await import(pathToFileURL(path.resolve("scripts/beta-rapida.mjs")).href);
const de = v => JSON.parse(fs.readFileSync("pruebas-beta/" + v + ".json", "utf8")).node;
const noms = [...new Set(["calendario-subs","suscripciones-deteccion","gastos-subs-ya-recibo",...m.PAQUETE_FIJO.node, ...de("4.26.337"), ...de("4.26.335"), ...("subida-repite goals-review-remates ci-rapida metas-pull-transport versiones-gasto dividendo-reinvertido limite-sugerido tr-emparejado-nogo2 tr-emparejado-revision gemelo-deuda gemelo-nombre-parecido-305 ob-sin-nombre-claves state-merge-3way recibos-bajas-y-union subida-ob fin04-commit fin04-plan-three-way fin10-absorption-scope fin11-absorption-pending fin15-book-preference fin15-pendiente-contabilizada fin17-confirmed-absorptions fin19-cross-bank-identity fin19-r2-identity fin19-r3-chain dobles-conteos-282 refund-polarity pull-sin-cambios retirada-bancaria hist-import-dup merge-expenses-cloud recibo-un-cargo-un-recibo recibos-book-rival ob-renombrar compras-identicas-ids enlace-otro-banco-231 recibos-t4-book-edit-state recibos-prueba-permanencia recibos-240-saldo recibos-237-dinero backup-snapshot recibos-tabla recibo-apuntado-a-mano sugerencia-apuntar apuntar-banco-reserva categoria-aprendida categorias-nuevas-794 taxonomia-completa gastos-recibo-sin-marca recibo-sin-marca-cache relevant-tests i18n-keys inicio-deps-ajustes budget-notis-deps recibo-invariante fixed-payment-state gemelos-incremental ob-iguales-ordinal ios-nativa auth-disposal auth-disposal-fit beta-rapida check-syntax notas-sin-duplicados release-notes-max memoria-espejo sync-memoria widget-coherente saldo-por-banco limite-sugerido presupuesto-servidor presupuesto-deudas-servidor saldos-sin-leer gastado-paridad").split(" ")])];
const cmd = x => { const r = txt.match(new RegExp('\\["' + x + '",\\s*\\["node",\\s*([^\\]]+)\\]')); if (r) return JSON.parse("[" + r[1] + "]"); const f = "tests/" + x + ".test.mjs"; return fs.existsSync(f) ? [f] : null; };
const mal = []; let hechas = 0;
for (const x of noms.filter((_, i) => i % n === k - 1)) { const a = cmd(x); hechas++;
  if (!a) { mal.push(x); apunta(x + " NO EXISTE"); continue; }
  const r = spawnSync("node", a, { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, TZ: "Europe/Madrid", GITHUB_REF_NAME: "beta" } });
  apunta(x + " EXIT " + r.status); if (r.status !== 0) { mal.push(x); fs.writeFileSync(path.join(SAL, "rojo-" + x + ".txt"), r.stdout + r.stderr); console.log((r.stdout + r.stderr).slice(-3000)); } }
fs.copyFileSync(T + "/min.html", "public/index.html");
apunta("NODE " + k + "/" + n + ": " + hechas + " de " + noms.length + " ficheros; rojos: " + (mal.join(",") || "ninguno")); process.exit(mal.length ? 1 : 0);
