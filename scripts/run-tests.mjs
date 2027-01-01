#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { trozoUnit, procesosBetaSources } from "./unit-shards.mjs";
import { trozoE2E, trozoPerf, esPerf, argsWorkersE2E } from "./e2e-shards.mjs";
import { correPaso } from "./paso-con-plazo.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const suiteStarted = performance.now();
const timings = [];
function recordTime(name, started) {
  timings.push({ name, ms: Math.round(performance.now() - started) });
}

function loadPlan() {
  const i = process.argv.indexOf("--plan");
  if (i < 0) {
    return { build: true, deno: true, playwright: true, e2e: "all", steps: "all", reason: "suite entera" };
  }
  const p = process.argv[i + 1];
  if (!p) { console.error("uso: node scripts/run-tests.mjs --plan relevant-plan.json"); process.exit(2); }
  return JSON.parse(fs.readFileSync(path.resolve(root, p), "utf8"));
}
const plan = loadPlan();
if (plan.reason) console.log("── plan: " + plan.reason + " ──");

/* TROZOS PARA LA CI EN PARALELO (8/11/2026). En serie, la suite entera de beta eran ~3,5 h en una
   sola máquina: ~1 h de beta-sources y ~2 h de los 2005 e2e con dos workers. Con `--part` cada job
   de Actions corre solo su trozo y `--shard=i/N` reparte beta-sources o los e2e entre varios.
   Sin `--part` todo sigue como siempre: `npm test` en local no cambia.
     all           build + unitarios + Deno + e2e (lo de siempre)
     unit          build + unitarios SIN beta-sources + Deno (con --shard, su trozo por peso:
                   scripts/unit-shards.mjs; el bloque Deno va entero en uno de ellos)
     beta-sources  build + solo beta-sources (con --shard, su parte por peso: crearRepartoBetaSources)
     e2e           build + e2e funcionales (con --shard, su trozo por peso: scripts/e2e-shards.mjs)
     e2e-perf      build + e2e de rendimiento, con un worker (con --shard, sus ficheros: trozoPerf) */
function argOf(name) {
  const eq = process.argv.find((a) => a.startsWith(name + "="));
  if (eq) return eq.slice(name.length + 1);
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
}
const PARTS = ["all", "unit", "beta-sources", "e2e", "e2e-perf"];
const part = argOf("--part") || "all";
const shard = argOf("--shard") || "";
if (!PARTS.includes(part)) { console.error("--part tiene que ser " + PARTS.join(" | ") + " (llegó «" + part + "»)"); process.exit(2); }
const shardOk = /^(\d+)\/(\d+)$/.exec(shard);
if (shard && (!shardOk || +shardOk[1] < 1 || +shardOk[1] > +shardOk[2])) { console.error("--shard va como i/N con 1 ≤ i ≤ N (llegó «" + shard + "»)"); process.exit(2); }
// Un trozo sin --part no tiene sentido: «la suite entera, pero un octavo» sería un verde a medias.
if (shard && !["unit", "beta-sources", "e2e", "e2e-perf"].includes(part)) { console.error("--shard solo vale con --part=unit, --part=beta-sources, --part=e2e o --part=e2e-perf"); process.exit(2); }
// --list: dice qué pasos correría este trozo (JSON) y sale sin build ni tests. Lo usa
// tests/ci-rapida.test.mjs para comprobar que la unión de los trozos es la suite entera.
const listOnly = process.argv.includes("--list");
if (part !== "all") console.log("── trozo: " + part + (shard ? " " + shard : "") + " ──");


const steps = [
  ["sec02-edge-limits-replay", ["node", "tests/sec02-edge-limits-replay.test.mjs"]],
  ["ingest-native-slots", ["node", "tests/ingest-native-slots.test.mjs"]],
  ["ingest-native-phase1", ["node", "tests/ingest-native-phase1.test.mjs"]],
  ["fixed-ispaidin", ["node", "tests/fixed-ispaidin.test.mjs"]],
  ["recibos-manual-pausa", ["node", "tests/recibos-manual-pausa.test.mjs"]],
  ["tr-notis-sordo", ["node", "tests/tr-notis-sordo.test.mjs"]],
  ["pro03-receipt-eve-forecast", ["node", "tests/pro03-receipt-eve-forecast.test.mjs"]],
  ["recibos-vispera-cambio-de-mes", ["node", "tests/recibos-vispera-cambio-de-mes.test.mjs"]],
  ["pr297-r2-plan-sync", ["node", "--test", "--test-concurrency=1", "tests/pr297-r2-plan-sync.test.mjs"]],
  ["fin04-commit", ["node", "--test", "--test-concurrency=1", "tests/fin04-commit.test.mjs"]],
  ["fin36-debt-madrid-month", ["node", "tests/fin36-debt-madrid-month.test.mjs"]],
  ["inicio-mes-futuro", ["node", "tests/inicio-mes-futuro.test.mjs"]],
  ["fin17-confirmed-absorptions", ["node", "--test", "--test-concurrency=1", "tests/fin17-confirmed-absorptions.test.mjs"]],
  ["fin11-absorption-pending", ["node", "--test", "--test-concurrency=1", "tests/fin11-absorption-pending.test.mjs"]],
  ["ux16-haptics", ["node", "--test", "tests/ux16-haptics.test.mjs"]],
  ["countup-no-baja", ["node", "--test", "tests/countup-no-baja.test.mjs"]],
  ["avatar-iniciales", ["node", "--test", "tests/avatar-iniciales.test.mjs"]],
  ["ux16-ajustador", ["node", "--test", "tests/ux16-ajustador.test.mjs"]],
  ["vibracion-fija", ["node", "--test", "tests/vibracion-fija.test.mjs"]],
  ["inicio-deuda-futura", ["node", "--test", "tests/inicio-deuda-futura.test.mjs"]],
  ["fin37-debt-startday-once", ["node", "tests/fin37-debt-startday-once.test.mjs"]],
  ["run-deno-tests", ["node", "tests/run-deno-tests.test.mjs"]],
  ["inicio-grafica-reservas", ["node", "tests/inicio-grafica-reservas.test.mjs"]],
  ["grafica-1m-ultimo-dia", ["node", "tests/grafica-1m-ultimo-dia.test.mjs"]],
  ["patrimonio-serie-oraculo", ["node", "tests/patrimonio-serie-oraculo.test.mjs"]],
  ["patrimonio-nominas-comparacion", ["node", "tests/patrimonio-nominas-comparacion.test.mjs"]],
  ["patrimonio-fase-405", ["node", "tests/patrimonio-fase-405.test.mjs"]],
  ["compras-identicas-ids", ["node", "--test", "tests/compras-identicas-ids.test.mjs"]],
  ["deudas-metas-edicion", ["node", "tests/deudas-metas-edicion.test.mjs"]],
  ["deudas-metas-revision", ["node", "tests/deudas-metas-revision.test.mjs", "--mutations"]],
  ["deudas-plazo-cuota", ["node", "tests/deudas-plazo-cuota.test.mjs"]],
  ["deudas-fin-mes", ["node", "--test", "--test-concurrency=1", "tests/deudas-fin-mes.test.mjs"]],
  ["deudas-mes-madrid", ["node", "--test", "--test-concurrency=1", "tests/deudas-mes-madrid.test.mjs"]],
  ["deudas-alargar-plazo", ["node", "tests/deudas-alargar-plazo.test.mjs"]],
  ["deudas-lo-descuento", ["node", "tests/deudas-lo-descuento.test.mjs"]],
  ["lo-descuento-undo", ["node", "--test", "tests/lo-descuento-undo.test.mjs"]],
  ["deudas-tae-descuento", ["node", "tests/deudas-tae-descuento.test.mjs"]],
  ["refund-polarity", ["node", "--test", "tests/refund-polarity.test.mjs"]],
  ["retencion-soltada", ["node", "--test", "--test-concurrency=1", "tests/retencion-soltada.test.mjs"]],
  ["fin10-absorption-scope", ["node", "--test", "tests/fin10-absorption-scope.test.mjs"]],
  ["deudas-plazo-aviso", ["node", "tests/deudas-plazo-aviso.test.mjs"]],
  ["deuda-globo", ["node", "tests/deuda-globo.test.mjs"]],
  ["deudas-plazo-submit", ["node", "tests/deudas-plazo-submit.test.mjs"]],
  ["fin15-pendiente-contabilizada", ["node", "--test", "--test-concurrency=1", "tests/fin15-pendiente-contabilizada.test.mjs"]],
  ["fin15-book-preference", ["node", "--test", "--test-concurrency=1", "tests/fin15-book-preference.test.mjs"]],
  ["prod117-edge-compat", ["node", "tests/prod117-edge-compat.test.mjs"]],
  ["backclose-history", ["node", "tests/backclose-history.test.mjs"]],
  ["gastos-mes-madrid", ["node", "tests/gastos-mes-madrid.test.mjs"]],
  ["appstate-listener-cleanup", ["node", "tests/appstate-listener-cleanup.test.mjs"]],
  ["banknotif-listener-cleanup", ["node", "tests/banknotif-listener-cleanup.test.mjs"]],
  ["auth-disposal", ["node", "tests/auth-disposal.test.mjs"]],
  ["auth-disposal-fit", ["node", "tests/auth-disposal-fit.test.mjs"]],
  ["nueva-contrasena", ["node", "tests/nueva-contrasena.test.mjs"]],
  ["sesion-cerrada", ["node", "tests/sesion-cerrada.test.mjs"]],
  ["dashboard-memo-instrument", ["node", "tests/dashboard-memo-instrument.test.mjs"]],
  ["supabase-workflow", ["node", "tests/supabase-workflow.test.mjs"]],
  ["uptime", ["node", "tests/uptime.test.mjs"]],
  ["debt-payment-state", ["node", "tests/debt-payment-state.test.mjs"]],
  ["plazos-deuda", ["node", "tests/plazos-deuda.test.mjs"]],
  ["deuda-ultima-cuota", ["node", "tests/deuda-ultima-cuota.test.mjs"]],
  ["deuda-ultima-cuota-sin-cargo", ["node", "tests/deuda-ultima-cuota-sin-cargo.test.mjs"]],
  ["cobros-parciales", ["node", "tests/cobros-parciales.test.mjs"]],
  ["deuda-trozo-nombre", ["node", "tests/deuda-trozo-nombre.test.mjs"]],
  ["recibos-centimos", ["node", "tests/recibos-centimos.test.mjs"]],
  ["amortizar-centimos", ["node", "tests/amortizar-centimos.test.mjs"]],
  ["viaje", ["node", "tests/viaje.test.mjs"]],
  ["bizum-concepto", ["node", "tests/bizum-concepto.test.mjs"]],
  ["amortizar-resto-vencida", ["node", "tests/amortizar-resto-vencida.test.mjs"]],
  ["red-viva", ["node", "tests/red-viva.test.mjs"]],
  ["freno-red", ["node", "tests/freno-red.test.mjs"]],
  ["deudas-fin-centimos", ["node", "tests/deudas-fin-centimos.test.mjs"]],
  ["din05-dia-31", ["node", "tests/din05-dia-31.test.mjs"]],
  ["backfill-lotes", ["node", "tests/backfill-lotes.test.mjs"]],
  ["versiones-gasto", ["node", "tests/versiones-gasto.test.mjs"]],
  ["f10-actualizar-en-curso", ["node", "tests/f10-actualizar-en-curso.test.mjs"]],
  ["din06-te-deben-remates", ["node", "tests/din06-te-deben-remates.test.mjs"]],
  ["deuda-ultima-marca", ["node", "tests/deuda-ultima-marca.test.mjs"]],
  ["payment-evidence-ui", ["node", "tests/payment-evidence-ui.test.mjs"]],
  ["f937-cargos-ficha", ["node", "tests/f937-cargos-ficha.test.mjs"]],
  ["f937-recibo-adelantado", ["node", "tests/f937-recibo-adelantado.test.mjs"]],
  ["f937b-traspaso-tarjeta", ["node", "tests/f937b-traspaso-tarjeta.test.mjs"]],
  ["asistente-ordenes", ["node", "tests/asistente-ordenes.test.mjs"]],
  ["asistente-crear", ["node", "tests/asistente-crear.test.mjs"]],
  ["payment-presentation", ["node", "tests/payment-presentation.test.mjs"]],

  ["gastos-periodo", ["node", "tests/gastos-periodo.test.mjs"]],
  ["gastos-v5-cifra", ["node", "tests/gastos-v5-cifra.test.mjs"]],
  ["retirada-bancaria", ["node", "tests/retirada-bancaria.test.mjs"]],
  ["own-transfer-confirm", ["node", "tests/own-transfer-confirm.test.mjs"]],
  ["source-action-recibo-ack", ["node", "tests/source-action-recibo-ack.test.mjs"]],
  ["backup-snapshot", ["node", "tests/backup-snapshot.test.mjs"]],
  ["exportar-datos", ["node", "tests/exportar-datos.test.mjs"]],
  ["backup-sin-datos-banco", ["node", "tests/backup-sin-datos-banco.test.mjs"]],
  ["bank-merchant-category", ["node", "tests/bank-merchant-category.test.mjs"]],
  ["ob-sin-nombre-claves", ["node", "tests/ob-sin-nombre-claves.test.mjs"]],
  ["logs-privacidad", ["node", "tests/logs-privacidad.test.mjs"]],
  ["avisos", ["node", "tests/avisos.test.mjs"]],
  ["help-assistant", ["node", "tests/help-assistant.test.mjs"]],
  ["guard-privacy", ["node", "scripts/guard-privacy.mjs"]],
  ["pre-push-historial", ["node", "--test", "--test-concurrency=1", "tests/pre-push-historial.test.mjs"]],
  ["check-syntax", ["node", "scripts/check-syntax.mjs"]],
  ["pure-logic-notes", ["node", "tests/pure-logic-notes.test.mjs"]],
  ["beta-source-parse", ["node", "tests/beta-source-parse.test.mjs"]],
  ["i18n-keys", ["node", "tests/i18n-keys.test.mjs"]],
  ["sin-cuenta-textos", ["node", "tests/sin-cuenta-textos.test.mjs"]],
  ["i18n-categorias", ["node", "tests/i18n-categorias.test.mjs"]],
  ["i18n-bundle", ["node", "tests/i18n-bundle.test.mjs"]],
  ["textos-version-prod", ["node", "tests/textos-version-prod.test.mjs"]],
  ["novedades-vinnetas", ["node", "tests/novedades-vinnetas.test.mjs"]],
  ["aely-logo-unico", ["node", "tests/aely-logo-unico.test.mjs"]],
  ["icono-fuvy", ["node", "tests/icono-fuvy.test.mjs"]],
  ["arranque-android", ["node", "tests/arranque-android.test.mjs"]],
  ["release-notes-max", ["node", "tests/release-notes-max.test.mjs"]],
  ["beta-tandas-vacias", ["node", "tests/beta-tandas-vacias.test.mjs"]],
  ["beta-pruebas-cada-beta", ["node", "tests/beta-pruebas-cada-beta.test.mjs"]],
  ["beta-veredictos", ["node", "tests/beta-veredictos.test.mjs"]],
  ["listo-actor", ["node", "tests/listo-actor.test.mjs"]],
  ["beta-sources", ["node", "tests/beta-sources.test.mjs"]],
  ["novedades-idiomas", ["node", "tests/novedades-idiomas.test.mjs"]],
  ["categorias-dual", ["node", "tests/categorias-dual.test.mjs"]],
  ["categorias-motor", ["node", "tests/categorias-motor.test.mjs"]],
  ["categorias-motor-tanda2", ["node", "tests/categorias-motor-tanda2.test.mjs"]],
  ["categorias-motor-v4", ["node", "tests/categorias-motor-v4.test.mjs"]],
  ["categorias-motor-v4-guardado", ["node", "tests/categorias-motor-v4-guardado.test.mjs"]],
  ["categorias-nuevas-794", ["node", "tests/categorias-nuevas-794.test.mjs"]],
  ["subcategorias-817", ["node", "tests/subcategorias-817.test.mjs"]],
  ["taxonomia-completa", ["node", "tests/taxonomia-completa.test.mjs"]],
  ["f860c-feria-suscripciones", ["node", "tests/f860c-feria-suscripciones.test.mjs"]],
  ["f860d-catalogo-completo", ["node", "tests/f860d-catalogo-completo.test.mjs"]],
  ["categorias-buscar", ["node", "tests/categorias-buscar.test.mjs"]],
  ["categoria-belleza", ["node", "tests/categoria-belleza.test.mjs"]],
  ["autocat-marcas", ["node", "tests/autocat-marcas.test.mjs"]],
  ["suministros-legacy", ["node", "tests/suministros-legacy.test.mjs"]],
  ["docs-frescura", ["node", "tests/docs-frescura.test.mjs"]],
  ["docs-frescura-history", ["node", "tests/docs-frescura-history.test.mjs"]],
  ["relevant-tests", ["node", "tests/relevant-tests.test.mjs"]],
  ["ci-rapida", ["node", "tests/ci-rapida.test.mjs"]],
  ["ci-base-verde", ["node", "tests/ci-base-verde.test.mjs"]],
  ["beta-rapida", ["node", "tests/beta-rapida.test.mjs"]],
  ["pesos-e2e", ["node", "tests/pesos-e2e.test.mjs"]],
  ["ci-reparto-e2e", ["node", "tests/ci-reparto-e2e.test.mjs"]],
  ["paso-con-plazo", ["node", "tests/paso-con-plazo.test.mjs"]],
  ["e2e-serve-cierra", ["node", "tests/e2e-serve-cierra.test.mjs"]],
  // La suite de Pages puede durar más que el antiguo tope de diez minutos del promote.
  ["wait-promote-deploy", ["node", "tests/wait-promote-deploy.test.mjs"]],
  // El espejo de la memoria en docs/memoria/ tiene que ir al día: es lo único que ve una sesión
  // que no corra en este PC (móvil, Cursor, otra IA). En una máquina sin memoria local —el CI—
  // el script sale en verde sin hacer nada, así que esto solo pincha aquí, que es donde se arregla.
  ["memoria-espejo", ["node", "scripts/sync-memoria.mjs", "--check"]],
  ["sync-memoria", ["node", "tests/sync-memoria.test.mjs"]],
  // Los logos de banco salen del PNG oficial: si alguien los edita a mano, esto lo caza.
  ["logos-bancos", ["node", "scripts/logos-bancos.mjs", "--check"]],
  // Los de las empresas salen de simple-icons y la regla de «qué marca es» vive en la app.
  ["logos-inversiones", ["node", "scripts/logos-inversiones.mjs", "--check"]],
  // Y QUIÉN lleva cada logo: fila de banco → logo del banco, fila de empresa → LogoInv. Se
  // rompió en las dos direcciones el 11/9 y ningún test lo vio.
  ["logo-banco-o-empresa", ["node", "tests/logo-banco-o-empresa.test.mjs"]],
  // Quitar un banco tiene que limpiar SU cuenta de Cartera, y un enlace a medio autorizar tiene
  // que avisar. Los tres sustos de CaixaBank del 11/9.
  ["quitar-banco-y-pendiente", ["node", "tests/quitar-banco-y-pendiente.test.mjs"]],
  // Renovar un banco vivo y no llegar al final: sigue funcionando, se cortó o nunca estuvo (23/12).
  ["bancos-no-renovado", ["node", "tests/bancos-no-renovado.test.mjs"]],
  // CaixaBank desde un móvil: a quién le salen los pasos y qué dicen (26/12).
  ["banco-pasos", ["node", "tests/banco-pasos.test.mjs"]],
  // Cambiar de cartera entre el toque y la salida: el permiso no sale en la otra (23/12).
  ["bancos-otra-cartera", ["node", "tests/bancos-otra-cartera.test.mjs"]],
  ["bancos-sin-cuentas", ["node", "tests/bancos-sin-cuentas.test.mjs"]],
  // Mis bancos y Cartera, mismo saldo por cuenta (Mis bancos sumaba la base del anclaje, 2/12).
  ["mis-bancos-saldo", ["node", "tests/mis-bancos-saldo.test.mjs"]],
  ["mis-bancos-sin-conciliacion", ["node", "tests/mis-bancos-sin-conciliacion.test.mjs"]],
  // El día se agrupa en hora local, no en UTC: si no, el mismo día sale DOS veces de cabecera.
  // Se relanza solo con TZ=Europe/Madrid — en una máquina en UTC el fallo es invisible.
  ["dia-local-no-utc", ["node", "tests/dia-local-no-utc.test.mjs"]],
  ["move-account", ["node", "tests/move-account.test.mjs"]],
  ["broker-order", ["node", "tests/broker-order.test.mjs"]],
  ["merge-expenses-cloud", ["node", "tests/merge-expenses-cloud.test.mjs"]],
  ["merge-pendiente-1300", ["node", "tests/merge-pendiente-1300.test.mjs"]],
  ["merge-nube-405", ["node", "tests/merge-nube-405.test.mjs"]],
  ["fin19-r2-identity", ["node", "--test", "--test-concurrency=1", "tests/fin19-r2-identity.test.mjs"]],
  ["fin19-r3-chain", ["node", "--test", "--test-concurrency=1", "tests/fin19-r3-chain.test.mjs"]],
  ["fin19-r4-renamed-widget", ["node", "--test", "--test-concurrency=1", "tests/fin19-r4-renamed-widget.test.mjs"]],
  ["fin19-r4-pull-counter", ["node", "--test", "--test-concurrency=1", "tests/fin19-r4-pull-counter.test.mjs"]],
  ["fin19-r5-counter", ["node", "--test", "--test-concurrency=1", "tests/fin19-r5-counter.test.mjs"]],
  ["fin19-r5-remote-rename", ["node", "--test", "--test-concurrency=1", "tests/fin19-r5-remote-rename.test.mjs"]],
  ["fin19-r7-ficha-rename", ["node", "--test", "--test-concurrency=1", "tests/fin19-r7-ficha-rename.test.mjs"]],
  ["fin29-30-rename-scope", ["node", "--test", "--test-concurrency=1", "tests/fin29-30-rename-scope.test.mjs"]],
  ["fin29-30-backfill-identity", ["node", "--test", "--test-concurrency=1", "tests/fin29-30-backfill-identity.test.mjs"]],
  ["fin19-r8-ficha-income", ["node", "--test", "--test-concurrency=1", "tests/fin19-r8-ficha-income.test.mjs"]],
  ["nocard-dueno-sin-saber", ["node", "tests/nocard-dueno-sin-saber.test.mjs"]],
  ["invitada-base-de-x", ["node", "tests/invitada-base-de-x.test.mjs"]],
  ["invitada-ack-du", ["node", "tests/invitada-ack-du.test.mjs"]],
  ["fin19-r3-scope-cost", ["node", "--test", "--test-concurrency=1", "tests/fin19-r3-scope-cost.test.mjs"]],
  ["fin19-cross-bank-identity", ["node", "--test", "--test-concurrency=1", "tests/fin19-cross-bank-identity.test.mjs"]],
  // La categoría que él elige no la deshace un pull ni la palabra clave del servidor (INC-0210-02).
  ["categoria-manual-persistente", ["node", "tests/categoria-manual-persistente.test.mjs"]],
  // La ficha de un ingreso del banco también deja cambiar la categoría, sin aprender ni comprar fondo (22/12).
  ["ingreso-categoria", ["node", "tests/ingreso-categoria.test.mjs"]],
  // El dividendo que Trade Republic reinvierte solo no es ingreso ni gasto, y ante la duda cuenta (22/12).
  ["dividendo-reinvertido", ["node", "tests/dividendo-reinvertido.test.mjs"]],
  // Con un móvil sin actualizar al lado, sus dos apuntes no van y vienen entre categorías sin fin (24/12).
  ["dividendo-vaiven", ["node", "tests/dividendo-vaiven.test.mjs"]],
  // Marcar a mano una compra como Inversión no la suma al fondo del plan, y quitarla no resta dos veces (23/12).
  ["inversion-a-mano", ["node", "tests/inversion-a-mano.test.mjs"]],
  ["nomina-reenviada", ["node", "tests/nomina-reenviada.test.mjs"]],
  // El banco corrige la cuenta de un movimiento: sigue siendo uno, no se cuenta dos veces (23/12).
  ["cuenta-corregida", ["node", "tests/cuenta-corregida.test.mjs"]],
  ["nomina-si-otro-importe", ["node", "tests/nomina-si-otro-importe.test.mjs"]],
  ["nomina-adelantada-pregunta", ["node", "tests/nomina-adelantada-pregunta.test.mjs"]],
  // La nómina que llega antes, con otro nombre y otro importe, no se suma dos veces (28/12).
  ["nomina-nombre-aprendido", ["node", "tests/nomina-nombre-aprendido.test.mjs"]],
  ["nomina-memoria", ["node", "tests/nomina-memoria.test.mjs"]],
  // Mientras no conteste, la cifra no se mueve y la pregunta sigue viva, también al cambiar de mes (28/12).
  ["nomina-pregunta-viva", ["node", "tests/nomina-pregunta-viva.test.mjs"]],
  // Lo que él corrige se aplica al siguiente cargo del mismo comercio sin pisar lo puesto a mano (19/11).
  ["categoria-aprendida", ["node", "tests/categoria-aprendida.test.mjs"]],
  ["security", ["node", "tests/security.test.mjs"]],
  ["no-lock-icons", ["node", "tests/no-lock-icons.test.mjs"]],
  // Toda tabla de supabase/migrations con RLS y políticas atadas a auth.uid() (repo público + anon key en el cliente).
  ["rls-aislamiento", ["node", "tests/rls-aislamiento.test.mjs"]],
  ["webdebug-guard", ["node", "tests/webdebug-guard.test.mjs"]],
  ["gastos-active-bus", ["node", "tests/gastos-active-bus.test.mjs"]],
  ["budget-notis-deps", ["node", "tests/budget-notis-deps.test.mjs"]],
  ["notis-consentimiento", ["node", "tests/notis-consentimiento.test.mjs"]],
  ["track-asentar-raf", ["node", "tests/track-asentar-raf.test.mjs"]],
  ["carrusel-android-apoyo", ["node", "--test", "tests/carrusel-android-apoyo.test.mjs"]],
  ["carrusel-android-fila-barra", ["node", "--test", "tests/carrusel-android-fila-barra.test.mjs"]],
  ["season-detalle", ["node", "tests/season-detalle.test.mjs"]],
  ["edge-sintaxis", ["node", "tests/edge-sintaxis.test.mjs"]],
  ["presupuesto-rendimiento", ["node", "tests/presupuesto-rendimiento.test.mjs"]],
  ["finance-core", ["node", "tests/finance-core.test.mjs"]],
  ["ob-ingresos", ["node", "tests/ob-ingresos.test.mjs"]],
  ["manual-income-review", ["node", "tests/manual-income-review.test.mjs"]],
  ["h2-account-phases", ["node", "tests/h2-account-phases.test.mjs"]],
  ["h2-account-identity", ["node", "tests/h2-account-identity.test.mjs"]],
  ["bank-sync-paging", ["node", "tests/bank-sync-paging.test.mjs"]],
  ["bank-freno", ["node", "tests/bank-freno.test.mjs"]],
  ["bank-rate-contracts", ["node", "tests/bank-rate-contracts.test.mjs"]],
  ["bank-callback-state", ["node", "tests/bank-callback-state.test.mjs"]],
  ["bank-confirm", ["node", "tests/bank-confirm.test.mjs"]],
  ["bank-rate-client", ["node", "tests/bank-rate-client.test.mjs"]],
  ["bank-autosync", ["node", "tests/bank-autosync.test.mjs"]],
  ["bank-download-incomplete", ["node", "tests/bank-download-incomplete.test.mjs"]],
  ["bank-sync-progreso", ["node", "tests/bank-sync-progreso.test.mjs"]],
  ["bank-sync-acuse", ["node", "tests/bank-sync-acuse.test.mjs"]],
  ["subida-ob", ["node", "--test", "--test-concurrency=1", "tests/subida-ob.test.mjs"]],
  ["bank-reconnect", ["node", "tests/bank-reconnect.test.mjs"]],
  ["bank-reconnect-vivo", ["node", "tests/bank-reconnect.test.mjs", "--vivo"]],
  ["bank-renovar", ["node", "tests/bank-renovar.test.mjs"]],
  ["bank-permiso-largo", ["node", "tests/bank-permiso-largo.test.mjs"]],
  ["bank-revoke-callback-race", ["node", "tests/bank-revoke-callback-race.test.mjs"]],
  ["ob-hueco-sync", ["node", "tests/ob-hueco-sync.test.mjs"]],
  ["ob-hueco-recuperado", ["node", "tests/ob-hueco-recuperado.test.mjs"]],
  ["reserva-dinero", ["node", "tests/reserva-dinero.test.mjs"]],
  ["metas-ahorro-mensual", ["node", "tests/metas-ahorro-mensual.test.mjs"]],
  ["ahorro-bolsas", ["node", "tests/ahorro-bolsas.test.mjs"]],
  ["metas-migracion", ["node", "tests/metas-migracion.test.mjs"]],
  ["plan-reparto-ahorromes", ["node", "tests/plan-reparto-ahorromes.test.mjs"]],
  ["gasto-real-medio", ["node", "tests/gasto-real-medio.test.mjs"]],
  ["meta-objetivo", ["node", "tests/meta-objetivo.test.mjs"]],
  ["meta-libertad-cartera", ["node", "tests/meta-libertad-cartera.test.mjs"]],
  ["datos-inversion-frescura", ["node", "tests/datos-inversion-frescura.test.mjs"]],
  ["colchon-efectivo", ["node", "tests/colchon-efectivo.test.mjs"]],
  ["libertad-meta", ["node", "tests/libertad-meta.test.mjs"]],
  ["meta-libertad-aportacion", ["node", "tests/meta-libertad-aportacion.test.mjs"]],
  ["meta-aportacion-enlazada", ["node", "tests/meta-aportacion-enlazada.test.mjs"]],
  ["metas-dinero-revision", ["node", "tests/metas-dinero-revision.test.mjs"]],
  ["metas-pull-transport", ["node", "tests/metas-pull-transport.test.mjs"]],
  ["goals-three-way", ["node", "--test", "tests/goals-three-way.test.mjs"]],
  ["goals-aporte-concurrente", ["node", "--test", "tests/goals-aporte-concurrente.test.mjs"]],
  ["goals-aporte-combinaciones", ["node", "--test", "tests/goals-aporte-combinaciones.test.mjs"]],
  ["goals-tabla", ["node", "--test", "tests/goals-tabla.test.mjs"]],
  ["goals-avisos", ["node", "--test", "tests/goals-avisos.test.mjs"]],
  ["goals-movil-viejo", ["node", "--test", "tests/goals-movil-viejo.test.mjs"]],
  ["goals-movil-viejo-aportes", ["node", "--test", "tests/goals-movil-viejo-aportes.test.mjs"]],
  ["goals-review-remates", ["node", "--test", "tests/goals-review-remates.test.mjs"]],
  ["nube-igual-conserva", ["node", "--test", "tests/nube-igual-conserva.test.mjs"]],
  ["goals-review2-remates", ["node", "--test", "tests/goals-review2-remates.test.mjs"]],
  ["goals-review3-reserve-conflict", ["node", "--test", "tests/goals-review3-reserve-conflict.test.mjs"]],
  ["persist-commit", ["node", "tests/persist-commit.test.mjs"]],
  ["month-budget-stats", ["node", "tests/month-budget-stats.test.mjs"]],
  ["dash-metricas", ["node", "tests/dash-metricas.test.mjs"]],
  ["inicio-v42", ["node", "tests/inicio-v42.test.mjs"]],
  ["inicio-deps-ajustes", ["node", "tests/inicio-deps-ajustes.test.mjs"]],
  ["inicio-mismo-dia", ["node", "tests/inicio-mismo-dia.test.mjs"]],
  ["inicio-transito-intereses", ["node", "tests/inicio-transito-intereses.test.mjs"]],
  ["patrimonio-traspaso-broker", ["node", "tests/patrimonio-traspaso-broker.test.mjs"]],
  ["patrimonio-traspaso-unico", ["node", "tests/patrimonio-traspaso-unico.test.mjs"]],
  ["cuenta-parte-mia", ["node", "tests/cuenta-parte-mia.test.mjs"]],
  ["informe-mes", ["node", "tests/informe-mes.test.mjs"]],
  ["jarvis-resumen", ["node", "tests/jarvis-resumen.test.mjs"]],
  ["presupuesto-categoria", ["node", "tests/presupuesto-categoria.test.mjs"]],
  ["month-window", ["node", "tests/month-window.test.mjs"]],
  ["dia-madrid-sin-intl", ["node", "tests/dia-madrid-sin-intl.test.mjs"]],
  ["fecha-icu72", ["node", "tests/fecha-icu72.test.mjs"]],
  ["presupuesto-servidor", ["node", "tests/presupuesto-servidor.test.mjs"]],
  ["plan-reparto", ["node", "tests/plan-reparto.test.mjs"]],
  ["limite-sugerido", ["node", "tests/limite-sugerido.test.mjs"]],
  ["gastos-recibo-sin-marca", ["node", "tests/gastos-recibo-sin-marca.test.mjs"]],
  ["recibo-sin-marca-cache", ["node", "tests/recibo-sin-marca-cache.test.mjs"]],
  ["recibo-variable-memo", ["node", "tests/recibo-variable-memo.test.mjs"]],
  ["plan-recordado", ["node", "--test", "tests/plan-recordado.test.mjs"]],
  ["deuda-filas", ["node", "tests/deuda-filas.test.mjs"]],
  ["gastado-paridad", ["node", "tests/gastado-paridad.test.mjs"]],
  ["despensa", ["node", "tests/despensa.test.mjs"]],
  ["despensa-motivo-1299", ["node", "tests/despensa-motivo-1299.test.mjs"]],
  ["despensa-ardillas", ["node", "tests/despensa-ardillas.test.mjs"]],
  ["despensa-dibujos", ["node", "--test", "tests/despensa-dibujos.test.mjs"]],
  ["chat-ardilla", ["node", "tests/chat-ardilla.test.mjs"]],
  ["chat-preguntame-gasto", ["node", "tests/chat-preguntame-gasto.test.mjs"]],
  ["caidas-273", ["node", "tests/caidas-273.test.mjs"]],
  ["plan-cifras-255", ["node", "tests/plan-cifras-255.test.mjs"]],
  ["plan-fin-deuda", ["node", "tests/plan-fin-deuda.test.mjs"]],
  ["plan-cerrado-interruptor", ["node", "tests/plan-cerrado-interruptor.test.mjs"]],
  ["deuda-interes", ["node", "tests/deuda-interes.test.mjs"]],
  ["deuda-ultima-cuota-mes", ["node", "tests/deuda-ultima-cuota-mes.test.mjs"]],
  ["deuda-medio-corregir", ["node", "tests/deuda-medio-corregir.test.mjs"]],
  ["importe-tecleado", ["node", "tests/importe-tecleado.test.mjs"]],
  ["deuda-saldo-banco", ["node", "tests/deuda-saldo-banco.test.mjs"]],
  ["deuda-alta-interes", ["node", "tests/deuda-alta-interes.test.mjs"]],
  ["presupuesto-deudas-servidor", ["node", "tests/presupuesto-deudas-servidor.test.mjs"]],
  ["cuotas-deudas", ["node", "tests/cuotas-deudas.test.mjs"]],
  ["meta-aportacion", ["node", "tests/meta-aportacion.test.mjs"]],
  ["widget-coherente", ["node", "tests/widget-coherente.test.mjs"]],
  ["widget-app-misma-fila", ["node", "tests/widget-app-misma-fila.test.mjs"]],
  ["traspaso-propio-derivado", ["node", "tests/traspaso-propio-derivado.test.mjs"]],
  ["plan-traspaso-tabla", ["node", "tests/plan-traspaso-tabla.test.mjs"]],
  ["traspaso-conjunta", ["node", "tests/traspaso-conjunta.test.mjs"]],
  ["paga-extra-mes", ["node", "tests/paga-extra-mes.test.mjs"]],
  ["comision-cajero", ["node", "tests/comision-cajero.test.mjs"]],
  ["pago-tarjeta", ["node", "tests/pago-tarjeta.test.mjs"]],
  ["hogar-pago-tarjeta", ["node", "tests/hogar-pago-tarjeta.test.mjs"]],
  ["pareja-nomina-traspaso-recibo", ["node", "tests/pareja-nomina-traspaso-recibo.test.mjs"]],
  ["ciclo-tope-ingresos", ["node", "tests/ciclo-tope-ingresos.test.mjs"]],
  ["devolucion-de-cargo-que-no-cuenta", ["node", "tests/devolucion-de-cargo-que-no-cuenta.test.mjs"]],
  ["ciclo-varios-sueldos", ["node", "tests/ciclo-varios-sueldos.test.mjs"]],
  ["ciclo-ingreso-recurrente", ["node", "tests/ciclo-ingreso-recurrente.test.mjs"]],
  ["widget-arbitraje", ["node", "tests/widget-arbitraje.test.mjs"]],
  ["native-event-debounce", ["node", "tests/native-event-debounce.test.mjs"]],
  ["pro03-native-precomputed-alert", ["node", "tests/pro03-native-precomputed-alert.test.mjs"]],
  ["widget-offline", ["node", "tests/widget-offline.test.mjs"]],
  ["widget-unknown-loss", ["node", "tests/widget-unknown-loss.test.mjs"]],
  ["widget-unknown-journal", ["node", "tests/widget-unknown-journal.test.mjs"]],
  ["widget-notificacion-render", ["node", "tests/widget-notificacion-render.test.mjs"]],
  ["widget-inicio-paridad", ["node", "tests/widget-inicio-paridad.test.mjs"]],
  ["widget-cifra-guardada", ["node", "--test", "tests/widget-cifra-guardada.test.mjs"]],
  ["widget-puente-ciclo", ["node", "tests/widget-puente-ciclo.test.mjs"]],
  ["ob-renombrar", ["node", "tests/ob-renombrar.test.mjs"]],
  ["expense-transfer-rename", ["node", "--test", "--test-concurrency=1", "tests/expense-transfer-rename.test.mjs"]],
  ["divisa-original", ["node", "tests/divisa-original.test.mjs"]],
  ["wallet-notis", ["node", "tests/wallet-notis.test.mjs"]],
  ["ingest-comercio-numerico", ["node", "tests/ingest-comercio-numerico.test.mjs"]],
  ["invest-category", ["node", "tests/invest-category.test.mjs"]],
  ["recompensas-tr", ["node", "tests/recompensas-tr.test.mjs"]],
  ["tr-monthly-invest-confirm", ["node", "tests/tr-monthly-invest-confirm.test.mjs"]],
  ["fx-multi", ["node", "tests/fx-multi.test.mjs"]],
  ["categories", ["node", "tests/categories.test.mjs"]],
  ["gasolina-taxi", ["node", "tests/gasolina-taxi.test.mjs"]],
  ["movilidad-categorias", ["node", "tests/movilidad-categorias.test.mjs"]],
  ["revo-parse", ["node", "tests/revo-parse.test.mjs"]],
  ["revo-num", ["node", "tests/revo-num.test.mjs"]],
  ["debts", ["node", "tests/debts.test.mjs"]],
  ["ingest-classify", ["node", "tests/ingest-classify.test.mjs"]],
  ["ingest-identity", ["node", "tests/ingest-identity.test.mjs"]],
  ["ingest-handler", ["node", "tests/ingest-handler.test.mjs"]],
  ["ios-nativa", ["node", "tests/ios-nativa.test.mjs"]],
  ["ingest-atajos-ios", ["node", "tests/ingest-atajos-ios.test.mjs"]],
  ["revo-golden", ["node", "tests/revo-golden.test.mjs"]],
  ["import-hoja", ["node", "tests/import-hoja.test.mjs"]],
  ["import-docx-pdf", ["node", "tests/import-docx-pdf.test.mjs"]],
  ["hist-import-dup", ["node", "tests/hist-import-dup.test.mjs"]],
  ["plan-charges", ["node", "tests/plan-charges.test.mjs"]],
  ["plan-ya-tenias", ["node", "tests/plan-ya-tenias.test.mjs"]],
  ["plan-enlazado-y-dias", ["node", "tests/plan-enlazado-y-dias.test.mjs"]],
  ["plan-recibos-cerrado", ["node", "tests/plan-recibos-cerrado.test.mjs"]],
  ["mes-cerrado-cobrado", ["node", "tests/mes-cerrado-cobrado.test.mjs"]],
  ["plan-inversion-una-vez", ["node", "tests/plan-inversion-una-vez.test.mjs"]],
  ["te-deben-ingresos", ["node", "--test", "--test-concurrency=1", "tests/te-deben-ingresos.test.mjs"]],
  ["recibo-cargo-pendiente", ["node", "tests/recibo-cargo-pendiente.test.mjs"]],
  ["banco-solo-ficha", ["node", "tests/banco-solo-ficha.test.mjs"]],
  ["cuenta-otra-moneda", ["node", "tests/cuenta-otra-moneda.test.mjs"]],
  ["saldos-sin-leer", ["node", "tests/saldos-sin-leer.test.mjs"]],
  ["cruces-405-reparto", ["node", "tests/cruces-405-reparto.test.mjs"]],
  ["cruces-405-planb", ["node", "tests/cruces-405-planb.test.mjs"]],
  ["noti-publicidad", ["node", "tests/noti-publicidad.test.mjs"]],
  ["fixed-day-reconcile", ["node", "tests/fixed-day-reconcile.test.mjs"]],
  ["fixed-payment-state", ["node", "tests/fixed-payment-state.test.mjs"]],
  ["recibos-ya-pagados-banco", ["node", "--test", "tests/recibos-ya-pagados-banco.test.mjs"]],
  ["gastos-subs-ya-recibo", ["node", "--test", "tests/gastos-subs-ya-recibo.test.mjs"]],
  ["calendario-subs", ["node", "--test", "tests/calendario-subs.test.mjs"]],
  ["marcas-logos", ["node", "--test", "tests/marcas-logos.test.mjs"]],
  ["chat-bajas", ["node", "--test", "tests/chat-bajas.test.mjs"]],
  ["chat-mover", ["node", "--test", "tests/chat-mover.test.mjs"]],
  ["suscripciones-deteccion", ["node", "--test", "tests/suscripciones-deteccion.test.mjs"]],
  ["detector-compra-suelta", ["node", "--test", "tests/detector-compra-suelta.test.mjs"]],
  ["dia-uno-madrid", ["node", "--test", "tests/dia-uno-madrid.test.mjs"]],
  ["mes-recibo", ["node", "--test", "tests/mes-recibo.test.mjs"]],
  ["mes-recibo-superficies", ["node", "--test", "tests/mes-recibo-superficies.test.mjs"]],
  ["recibos-husos", ["node", "--test", "tests/recibos-husos.test.mjs"]],
  ["recibos-cobro-distinto", ["node", "--test", "tests/recibos-cobro-distinto.test.mjs"]],
  ["recibos-237-dinero", ["node", "--test", "tests/recibos-237-dinero.test.mjs"]],
  ["dia-cobro-real", ["node", "--test", "tests/dia-cobro-real.test.mjs"]],
  ["recibos-238-fijos-dobles", ["node", "--test", "tests/recibos-238-fijos-dobles.test.mjs"]],
  ["recibos-240-saldo", ["node", "--test", "tests/recibos-240-saldo.test.mjs"]],
  ["cuota-dos-veces", ["node", "--test", "tests/cuota-dos-veces.test.mjs"]],
  ["saldos-240", ["node", "--test", "tests/saldos-240.test.mjs"]],
  ["dinero-240-clientes", ["node", "--test", "tests/dinero-240-clientes.test.mjs"]],
  ["dinero-ciclo", ["node", "--test", "tests/dinero-ciclo.test.mjs"]],
  ["recibo-apuntado-a-mano", ["node", "--test", "tests/recibo-apuntado-a-mano.test.mjs"]],
  ["recibos-tabla", ["node", "--test", "tests/recibos-tabla.test.mjs"]],
  ["puerta-trozo", ["node", "--test", "tests/puerta-trozo.test.mjs"]],
  ["toque-que-espera", ["node", "--test", "tests/toque-que-espera.test.mjs"]],
  ["valor-con-marca", ["node", "--test", "tests/valor-con-marca.test.mjs"]],
  ["recibos-prueba-permanencia", ["node", "--test", "tests/recibos-prueba-permanencia.test.mjs"]],
  ["recibos-renombrar", ["node", "tests/recibos-renombrar.test.mjs"]],
  ["recibos-t4-book-edit-state", ["node", "--test", "tests/recibos-t4-book-edit-state.test.mjs"]],
  ["recibo-vuelve-su-dia", ["node", "--test", "tests/recibo-vuelve-su-dia.test.mjs"]],
  ["recibos-book-rival", ["node", "tests/recibos-book-rival.test.mjs"]],
  ["recibo-domiciliado-sin-acreditar", ["node", "tests/recibo-domiciliado-sin-acreditar.test.mjs"]],
  ["recibo-invariante", ["node", "tests/recibo-invariante.test.mjs"]],
  ["recibo-un-cargo-un-recibo", ["node", "tests/recibo-un-cargo-un-recibo.test.mjs"]],
  ["fin27-book-charge-month", ["node", "tests/fin27-book-charge-month.test.mjs"]],
  ["fin27-balance-reanchor", ["node", "tests/fin27-balance-reanchor.test.mjs"]],
  ["ob-quitar-cuenta", ["node", "tests/ob-quitar-cuenta.test.mjs"]],
  ["recibos-bajas-y-union", ["node", "tests/recibos-bajas-y-union.test.mjs"]],
  ["recibos-meses-a-mano", ["node", "tests/recibos-meses-a-mano.test.mjs"]],
  ["recibos-pausa-cifra", ["node", "--test", "tests/recibos-pausa-cifra.test.mjs"]],
  ["fin25-charge-months", ["node", "--test", "--test-concurrency=1", "tests/fin25-charge-months.test.mjs"]],
  ["saldos-cierres-por-clave", ["node", "--test", "tests/saldos-cierres-por-clave.test.mjs"]],
  ["historico-medianoche", ["node", "--test", "tests/historico-medianoche.test.mjs"]],
  ["delta-mes-cuenta", ["node", "--test", "tests/delta-mes-cuenta.test.mjs"]],
  ["cuentas-clave-repetida", ["node", "--test", "tests/cuentas-clave-repetida.test.mjs"]],
  ["hist-pagos-mensuales", ["node", "tests/hist-pagos-mensuales.test.mjs"]],
  ["revo-metales-coste", ["node", "tests/revo-metales-coste.test.mjs"]],
  ["broker-motor", ["node", "tests/broker-motor.test.mjs"]],
  ["broker-degiro", ["node", "tests/broker-degiro.test.mjs"]],
  ["broker-ibkr", ["node", "tests/broker-ibkr.test.mjs"]],
  ["broker-api", ["node", "tests/broker-api.test.mjs"]],
  ["ibkr-caducidad", ["node", "tests/ibkr-caducidad.test.mjs"]],
  ["parsers-revolut", ["node", "tests/parsers/revolut.test.mjs"]],
  ["motor-debt", ["node", "tests/motor-debt.test.mjs"]],
  ["cuota-sin-dia", ["node", "tests/cuota-sin-dia.test.mjs"]],
  ["reconcile-bank", ["node", "tests/reconcile-bank.test.mjs"]],
  ["onboarding", ["node", "tests/onboarding.test.mjs"]],
  ["expense-bank", ["node", "tests/expense-bank.test.mjs"]],
  ["apuntar-banco-reserva", ["node", "tests/apuntar-banco-reserva.test.mjs"]],
  ["recibo-precio-descuento", ["node", "--test", "tests/recibo-precio-descuento.test.mjs"]],
  ["hogar-endurecido", ["node", "tests/hogar-endurecido.test.mjs"]],
  ["saldo-por-banco", ["node", "tests/saldo-por-banco.test.mjs"]],
  ["traspaso-abona-destino", ["node", "tests/traspaso-abona-destino.test.mjs"]],
  ["ingresos-como-recibos", ["node", "tests/ingresos-como-recibos.test.mjs"]],
  ["traspasos-tedeben-230", ["node", "tests/traspasos-tedeben-230.test.mjs"]],
  ["traspaso-nombre-234", ["node", "tests/traspaso-nombre-234.test.mjs"]],
  ["traspaso-guardado-transferencia", ["node", "--test", "tests/traspaso-guardado-transferencia.test.mjs"]],
  ["enlace-otro-banco-231", ["node", "tests/enlace-otro-banco-231.test.mjs"]],
  ["cifras-por-idioma", ["node", "tests/cifras-por-idioma.test.mjs"]],
  ["rol-cuenta-sin-salto", ["node", "tests/rol-cuenta-sin-salto.test.mjs"]],
  ["rol-cuenta-inversion", ["node", "tests/rol-cuenta-inversion.test.mjs"]],
  ["cuenta-tres-usos", ["node", "tests/cuenta-tres-usos.test.mjs"]],
  ["ota-bases-espejo", ["node", "tests/ota-bases-espejo.test.mjs"]],
  ["hist-dia-local", ["node", "tests/hist-dia-local.test.mjs"]],
  ["hist-fecha-que-baila", ["node", "tests/hist-fecha-que-baila.test.mjs"]],
  ["fechas-cache", ["node", "tests/fechas-cache.test.mjs"]],
  ["hist-uniq-por-banco", ["node", "tests/hist-uniq-por-banco.test.mjs"]],
  ["hist-book-reference", ["node", "tests/hist-book-reference.test.mjs"]],
  ["sync-manual-un-aviso", ["node", "tests/sync-manual-un-aviso.test.mjs"]],
  ["broker-sync-outcomes", ["node", "tests/broker-sync-outcomes.test.mjs"]],
  ["myinvestor-sync-outcomes", ["node", "tests/myinvestor-sync-outcomes.test.mjs"]],
  ["myinvestor-keepalive", ["node", "tests/myinvestor-keepalive.test.mjs"]],
  ["myinvestor-user-initiated", ["node", "tests/myinvestor-user-initiated.test.mjs"]],
  ["brokers-sesiones", ["node", "tests/brokers-sesiones.test.mjs"]],
  ["relogin-cortado", ["node", "tests/relogin-cortado.test.mjs"]],
  ["degiro-login", ["node", "tests/degiro-login.test.mjs"]],
  ["brokers-sin-fichero", ["node", "tests/brokers-sin-fichero.test.mjs"]],
  ["cartel-reconectar", ["node", "tests/cartel-reconectar.test.mjs"]],
  ["bank-callback-msg", ["node", "tests/bank-callback-msg.test.mjs"]],
  ["ronda-e2-nucleo", ["node", "tests/ronda-e2-nucleo.test.mjs"]],
  ["seg-e2-h", ["node", "tests/seg-e2-h.test.mjs"]],
  ["sw-trozos-sin-red", ["node", "--test", "tests/sw-trozos-sin-red.test.mjs"]],
  ["categorize-limitador", ["node", "tests/categorize-limitador.test.mjs"]],
  ["categorize-handler", ["node", "tests/categorize-handler.test.mjs"]],
  ["seguridad-hogar-eventos", ["node", "tests/seguridad-hogar-eventos.test.mjs"]],
  ["datos-compartidos-sql", ["node", "tests/datos-compartidos-sql.test.mjs"]],
  ["datos-myinvestor-sql", ["node", "tests/datos-myinvestor-sql.test.mjs"]],
  ["grants-migraciones", ["node", "tests/grants-migraciones.test.mjs"]],
  ["rls-cobertura", ["node", "tests/rls-cobertura.test.mjs"]],
  ["aislamiento-dos-usuarios", ["node", "tests/aislamiento-dos-usuarios.test.mjs"]],
  ["entitlements-acceso", ["node", "--test", "tests/entitlements-acceso.test.mjs"]],
  ["retencion", ["node", "tests/retencion.test.mjs"]],
  ["cascada-borrado", ["node", "tests/cascada-borrado.test.mjs"]],
  ["entrada-edge", ["node", "tests/entrada-edge.test.mjs"]],
  ["bucket-igual-que-balance", ["node", "tests/bucket-igual-que-balance.test.mjs"]],
  ["gastos-cabecera-grande-ciclo", ["node", "tests/gastos-cabecera-grande-ciclo.test.mjs"]],
  ["hogar-aportacion", ["node", "tests/hogar-aportacion.test.mjs"]],
  ["hogar-aportacion-ingreso", ["node", "tests/hogar-aportacion-ingreso.test.mjs"]],
  ["apk-sin-token-ingest", ["node", "tests/apk-sin-token-ingest.test.mjs"]],
  ["sugerencia-apuntar", ["node", "tests/sugerencia-apuntar.test.mjs"]],
  ["hist-cashback-par", ["node", "tests/hist-cashback-par.test.mjs"]],
  ["notas-sin-duplicados", ["node", "tests/notas-sin-duplicados.test.mjs"]],
  ["v4-cta-halo", ["node", "tests/v4-cta-halo.test.mjs"]],
  ["efectivo", ["node", "tests/efectivo.test.mjs"]],
  ["efectivo-cierre", ["node", "tests/efectivo-cierre.test.mjs"]],
  ["atm-dual", ["node", "tests/atm-dual.test.mjs"]],
  ["tr-open-banking", ["node", "tests/tr-open-banking.test.mjs"]],
  ["tr-login-v2", ["node", "tests/tr-login-v2.test.mjs"]],
  ["tr-emparejado-automatico", ["node", "tests/tr-emparejado-automatico.test.mjs"]],
  ["tr-plan-notis", ["node", "tests/tr-plan-notis.test.mjs"]],
  ["mi-fondo-notis", ["node", "tests/mi-fondo-notis.test.mjs"]],
  ["gemelo-deuda", ["node", "--test", "tests/gemelo-deuda.test.mjs"]],
  ["tr-emparejado-revision", ["node", "tests/tr-emparejado-revision.test.mjs"]],
  ["tr-emparejado-nogo2", ["node", "tests/tr-emparejado-nogo2.test.mjs"]],
  ["ob-iguales-ordinal", ["node", "tests/ob-iguales-ordinal.test.mjs"]],
  ["gemelos-incremental", ["node", "tests/gemelos-incremental.test.mjs"]],
  ["dobles-conteos-282", ["node", "--test", "tests/dobles-conteos-282.test.mjs"]],
  ["huella-bundle", ["node", "tests/huella-bundle.test.mjs"]],
  ["expense-note", ["node", "tests/expense-note.test.mjs"]],
  ["fin04-rename-note-ack", ["node", "--test", "tests/fin04-rename-note-ack.test.mjs"]],
  ["fin04-plan-three-way", ["node", "--test", "tests/fin04-plan-three-way.test.mjs"]],
  ["state-merge-3way", ["node", "--test", "tests/state-merge-3way.test.mjs"]],
  ["sondeo-estado", ["node", "--test", "tests/sondeo-estado.test.mjs"]],
  ["subida-repite", ["node", "--test", "tests/subida-repite.test.mjs"]],
  ["datos-delegados-cliente", ["node", "--test", "tests/datos-delegados-cliente.test.mjs"]],
  ["datos-p2c-cliente", ["node", "--test", "tests/datos-p2c-cliente.test.mjs"]],
  ["fin04-first-pull", ["node", "--test", "tests/fin04-first-pull.test.mjs"]],
  ["expense-id-cloud", ["node", "tests/expense-id-cloud.test.mjs"]],
  ["pull-historico-entero", ["node", "tests/pull-historico-entero.test.mjs"]],
  ["pull-sin-cambios", ["node", "tests/pull-sin-cambios.test.mjs"]],
  ["pull-a-ratos", ["node", "tests/pull-a-ratos.test.mjs"]],
  ["apertura-fluida", ["node", "tests/apertura-fluida.test.mjs"]],
  ["bank-connect-once", ["node", "tests/bank-connect-once.test.mjs"]],
  ["inv-dashboard", ["node", "tests/inv-dashboard.test.mjs"]],
  ["financing", ["node", "tests/financing.test.mjs"]],
  ["updates", ["node", "tests/updates.test.mjs"]],
  ["web-vieja-pwa", ["node", "tests/web-vieja-pwa.test.mjs"]],
  ["ota-firma", ["node", "tests/ota-firma.test.mjs"]],
  // #754 (integra 282): alias de comercio numerico, bar del lector y recompensas en cualquier banco.
  ["comercio-alias-754", ["node", "--test", "tests/comercio-alias-754.test.mjs"]],
  ["comercio-alias-754-visible", ["node", "tests/comercio-alias-754-visible.test.mjs"]],
  ["ingest-bar-numerico-754", ["node", "tests/ingest-bar-numerico-754.test.mjs"]],
  ["ingest-bar-numerico-966", ["node", "tests/ingest-bar-numerico-966.test.mjs"]],
  ["ingest-no-es-gasto-305", ["node", "tests/ingest-no-es-gasto-305.test.mjs"]],
  ["gemelo-nombre-parecido-305", ["node", "tests/gemelo-nombre-parecido-305.test.mjs"]],
  ["recompensas-cualquier-banco", ["node", "tests/recompensas-cualquier-banco.test.mjs"]],
  ["errtxt-alta", ["node", "tests/errtxt-alta.test.mjs"]],
  ["auth-captcha", ["node", "tests/auth-captcha.test.mjs"]],
];

/* UN TEST QUE NO ESTÁ EN ESTA LISTA NO EXISTE (2026-08-17).
   La lista se mantiene a mano, así que escribir un `tests/loquesea.test.mjs` y olvidarse de
   añadirlo aquí deja un fichero que se ve en el repo, se puede lanzar a mano y pasa… y que ni
   `npm test` ni el CI ejecutan jamás. Pasó con `widget-coherente` y `ob-renombrar`: dos guardianes
   de bugs de dinero (el widget que se contradecía y el gasto duplicado al renombrar) publicados en
   beta sin que nadie los corriera. Un guardián dormido es peor que ninguno, porque el verde de
   Actions te dice que están vigilando.
   Esto se comprueba ANTES de correr nada: si falta uno, no hay informe que valga. */
// Recursivo, y no «tests/ + tests/parsers/ a mano»: con la lista fija, un `tests/loquesea/x.test.mjs`
// en una carpeta nueva se colaba igual — el mismo agujero, una capa más abajo (aviso de Cursor).
const buscaTests = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true })
  .flatMap((d) => d.isDirectory() ? buscaTests(dir + "/" + d.name)
    : (d.name.endsWith(".test.mjs") ? [dir + "/" + d.name] : []));
const testsEnDisco = buscaTests("tests");
const enLaLista = new Set(steps.flatMap(([, cmd]) => cmd.slice(1)));
const huerfanos = testsEnDisco.filter((p) => !enLaLista.has(p));
if (huerfanos.length) {
  console.error("\n✕ tests que existen pero NADIE ejecuta:\n" +
    huerfanos.map((p) => "    · " + p).join("\n") +
    "\n  Añádelos a `steps` en scripts/run-tests.mjs (o bórralos si ya no sirven).");
  process.exit(1);
}

const denoEnLista = [
  "supabase/functions/_shared/ob-absorbed-pending.test.ts",
  "supabase/functions/_shared/ob-absorbed-confirmed.test.ts",
  "supabase/functions/_shared/input_handlers.test.ts",
  "supabase/functions/_shared/request_body.test.ts",
  "supabase/functions/_shared/myinvestor_inputs.test.ts",
  "supabase/functions/ingest/ingest.test.ts",
  "supabase/functions/ingest/native-identity.test.ts",
  "supabase/functions/ingest/descartes-log.test.ts",
  "supabase/functions/ingest/widget.test.ts",
  "supabase/functions/ingest/alerta-presupuesto.test.ts",
  "supabase/functions/_shared/crypto.test.ts",
  "supabase/functions/_shared/enablebanking.test.ts",
  "supabase/functions/_shared/myinvestor.test.ts",
  "supabase/functions/_shared/myinvestor-counter.test.ts",
  "supabase/functions/_shared/myinvestor-token-race.test.ts",
  "supabase/functions/delete-account/delete-account.test.ts",
  "supabase/functions/prices/prices.test.ts",
  "supabase/functions/bank-sync/demand-window.test.ts",
  "supabase/functions/bank-sync/attempt-budget.test.ts",
  "supabase/functions/bank-sync/overflow-resume.test.ts",
  "supabase/functions/bank-sync/demand-deadline.test.ts",
  "supabase/functions/bank-disconnect/lifecycle.test.ts",
  "supabase/functions/bank-callback/generation-fence.test.ts",
  "supabase/functions/_shared/imports-fijos.test.ts",
  // Lector de euros del plan de TR (revisión de Grok 07/12): precio por acción, medio número, miles con espacio, «EUR 50».
  "supabase/functions/_shared/euros-plan.test.ts",
  // «Pago confirmado» / «Compra autorizada» no son la petición del 3DS (i305-tr, 18/12).
  "supabase/functions/_shared/ruido-palabra.test.ts",
  // Devolución, coletilla «pendiente de confirmación» y el «a» catalán en los avisos de TR (i305-ingest, 18/12).
  "supabase/functions/_shared/tr-coletillas-305.test.ts",
  "supabase/functions/_shared/eb-revocar.test.ts",
  "supabase/functions/delete-account/revocacion.test.ts",
  "supabase/functions/_shared/errores-cerrados.test.ts",
  "supabase/functions/_shared/fallo-cerrado.test.ts",
  "supabase/functions/_shared/ratelimit-ip.test.ts",
  // Brókers por API (19/11): firma de Kraken contra el ejemplo oficial, códigos de Flex y que una
  // clave que pueda mover dinero no se guarde nunca.
  "supabase/functions/_shared/brokers/kraken.test.ts",
  "supabase/functions/_shared/brokers/ibkr.test.ts",
  "supabase/functions/_shared/brokers/handlers.test.ts",
  // Cartera compartida con dos correos (P5): uid de datos solo si la BD lo confirma, el Atajo del
  // invitado apunta al titular y el titular con miembros no puede borrar la cuenta.
  "supabase/functions/_shared/datos.test.ts",
  "supabase/functions/_shared/datos-funciones.test.ts",
  // Fallo pasajero de la RPC = 503 sin escribir, con el index.ts real de cada función (verificación 03/12).
  "supabase/functions/_shared/datos-caida.test.ts",
];
const buscaDeno = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true })
  .flatMap((d) => d.isDirectory() ? buscaDeno(dir + "/" + d.name)
    : (d.name.endsWith(".test.ts") ? [dir + "/" + d.name] : []));
const denoHuerfanos = buscaDeno("supabase").filter((p) => !denoEnLista.includes(p));
if (denoHuerfanos.length) {
  console.error("\n✕ tests Deno que existen pero NADIE ejecuta:\n" +
    denoHuerfanos.map((p) => "    · " + p).join("\n") +
    "\n  Añádelos a `denoTests` en scripts/run-tests.mjs.");
  process.exit(1);
}

let failed = false;
const planSteps = plan.steps === "all" || !plan.steps
  ? steps
  : steps.filter(([name]) => plan.steps.includes(name));
const unitSteps = planSteps.filter(([name]) => name !== "beta-sources");
// El bloque Deno cuenta como un paso más del reparto («ingest-deno»): va entero en un solo trozo.
const denoEnPlan = plan.deno !== false;
const unitMios = part === "unit" && shard
  ? new Set(trozoUnit([...unitSteps.map(([name]) => name), ...(denoEnPlan ? ["ingest-deno"] : [])], shard))
  : null;
const runSteps = part === "all" ? planSteps
  : part === "unit" ? unitSteps.filter(([name]) => !unitMios || unitMios.has(name))
  : part === "beta-sources" ? planSteps.filter(([name]) => name === "beta-sources")
  : [];
const runDeno = denoEnPlan && (part === "all" || (part === "unit" && (!unitMios || unitMios.has("ingest-deno"))));
/* Specs que abre este trozo: lo mismo para correr que para --list (tests/ci-reparto-e2e.test.mjs
   comprueba sobre esta lista que la unión de los trozos es la suite entera). */
const e2eSpecs = part === "unit" || part === "beta-sources" || plan.playwright === false || plan.e2e === "none" ? []
  : plan.e2e === "all" || !plan.e2e
    ? fs.readdirSync(path.join(root, "e2e"), { recursive: true })
      .filter(p => p.endsWith(".spec.mjs")).map(p => "e2e/" + p.replaceAll("\\", "/"))
    : plan.e2e;
const e2eGroups = [
  ...(part !== "e2e-perf" ? [["playwright-e2e", trozoE2E(e2eSpecs.filter(p => !esPerf(p)), shard), argsWorkersE2E(process.env)]] : []),
  ...(part !== "e2e" ? [["playwright-perf", trozoPerf(e2eSpecs.filter(esPerf), part === "e2e-perf" ? shard : ""), ["--workers=1"]]] : []),
];
if (listOnly) {
  console.log(JSON.stringify({ part, shard, steps: runSteps.map(([name]) => name), deno: runDeno, e2e: e2eGroups.flatMap(([, s]) => s) }));
  process.exit(0);
}

if (plan.build !== false) {
  console.log("── build-app ──");
  const started = performance.now();
  const build = spawnSync("node", ["scripts/build-app.mjs"], { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
  recordTime("build-app", started);
  if (build.status !== 0) process.exit(1);
} else {
  console.log("── build-app ── (omitido)");
}
if (part === "beta-sources" && !runSteps.length) console.log("\n── beta-sources ── (el plan no lo pide)");
for (const [name, cmd] of runSteps) {
  console.log(`\n── ${name}${name === "beta-sources" && shard ? " " + shard : ""} ──`);
  const started = performance.now();
  // El trozo de beta-sources lo elige el propio test (BETA_SOURCES_SHARD): solo él sabe qué es un test.
  // Entero va en varios procesos seguidos, cada uno con el heap vacío (procesosBetaSources: el OOM
  // del deploy de la 4.26.274).
  const trozos = name === "beta-sources" ? procesosBetaSources(shard, process.env) : [""];
  let ok = true;
  for (const trozo of trozos) {
    if (trozos.length > 1) console.log(`── beta-sources: proceso ${trozo} ──`);
    const env = trozo ? { ...process.env, BETA_SOURCES_SHARD: trozo } : process.env;
    const r = correPaso(trozo ? `${name} ${trozo}` : name, cmd, { cwd: root, env });
    if (r.status !== 0) ok = false;
  }
  recordTime(name, started);
  if (!ok) {
    failed = true;
    console.error(`\nFAILED: ${name}`);
  }
}

if (runDeno) {
  console.log("\n── ingest-deno ──");
  const denoTests = denoEnLista;
  for (const testFile of denoTests) {
    const started = performance.now();
    // descartes-log monta el MISMO handler real con los mismos dobles y añade dos secretos inventados: el servidor no debe hacerles caso.
    const denoArgs = testFile.includes("ingest/native-identity.test") || testFile.includes("ingest/descartes-log.test")
      ? ["test", "--allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,INGEST_NATIVE_TWINS" + (testFile.includes("descartes-log") ? ",INGEST_TOKEN,INGEST_USER_ID" : ""), "--config=supabase/functions/ingest/native-identity.deno.json", "--import-map=supabase/functions/ingest/native-identity.imports.json", testFile]
      : testFile.includes("myinvestor_inputs.test")
      ? ["test", "--allow-read=supabase/functions,src/modules/00-core.js", testFile]
      : testFile.includes("input_handlers.test")
      ? ["test", "--allow-read=supabase/functions,supabase/config.toml", testFile]
      : testFile.includes("bank-sync/attempt-budget.test")
      ? ["test", "--cached-only", "--no-lock", "--no-prompt", "--node-modules-dir=none", "--allow-read=supabase/functions", "--fail-fast=1", testFile]
      // overflow-resume lee también bank-sync/index.ts y src/modules (su contrato 12+1 se comprueba contra el código real): sin
      // --allow-read el job tests de la CI de la 4.26.181 caía con «NotCapable: Requires read access». Mismos argumentos que en run-deno-tests.mjs.
      : testFile.includes("bank-sync/overflow-resume.test")
      ? ["test", "--cached-only", "--no-lock", "--no-prompt", "--node-modules-dir=none", "--allow-read=supabase/functions,src/modules", "--fail-fast=1", testFile]
      : /myinvestor-(counter|token-race)\.test|bank-callback\/generation-fence\.test/.test(testFile)
      ? ["test", "--node-modules-dir=none", "--allow-read=supabase/functions", ...(testFile.includes("generation-fence.test") ? ["--fail-fast=1"] : []), testFile]
      : /imports-fijos\.test|bank-sync\/demand-deadline\.test|delete-account\/revocacion\.test|errores-cerrados\.test|brokers\/handlers\.test|datos-(funciones|caida)\.test/.test(testFile)
      ? ["test", "--allow-read=supabase/functions", testFile]
      : testFile.includes("crypto.test")
      ? ["test", "--allow-env", testFile]
      : ["test", testFile];
    const deno = spawnSync("deno", denoArgs, {
      cwd: root, stdio: "pipe", shell: process.platform === "win32",
    });
    const denoOut = (deno.stderr?.toString() || "") + (deno.stdout?.toString() || "");
    recordTime(testFile, started);
    if (deno.status === 0) {
      console.log(`  ✓ ${testFile}`);
    } else if (deno.error?.code === "ENOENT" || /not found|no se reconoce|not recognized/i.test(denoOut)) {
      console.log("  ⊘ deno no instalado, omitido");
      break;
    } else {
      if (denoOut) process.stderr.write(denoOut);
      failed = true;
      console.error(`FAILED: ${testFile}`);
    }
  }
} else {
  console.log("\n── ingest-deno ── (omitido)");
}

const e2ePart = part === "all" || part === "e2e" || part === "e2e-perf";
if (!e2ePart) {
  console.log("\n── playwright-e2e ── (otro trozo)");
} else if (!failed && plan.playwright !== false && plan.e2e !== "none") {
  console.log("\n── playwright-e2e ──");
  /* `npx playwright` depende de los wrappers de node_modules/.bin, y en este repo faltan en
     varias maquinas (Windows incluido): el runner respondia «"playwright" no se reconoce como un
     comando» y marcaba FAILED sin haber ejecutado un solo e2e. Eso es peor que un rojo: parece
     que la suite ha corrido y ha fallado. Si esta el CLI del paquete, se llama directo. */
  /* Un worktree no duplica `node_modules`: vive dos niveles bajo el checkout compartido. Si
     caemos a `npx`, puede arrancar otra versión de Playwright y todos los specs fallan antes de
     ejecutarse con «test() did not expect to be called here». Reutiliza primero el CLI exacto
     del checkout, igual que hacemos a mano en Windows (incidente 2026-09-17). */
  const pwCli = [
    path.join(root, "node_modules", "playwright", "cli.js"),
    path.resolve(root, "..", "..", "node_modules", "playwright", "cli.js"),
  ].find(p => fs.existsSync(p));
  // Las mediciones con CPU frenada competían con otros tres navegadores: scroll→swipe
  // daba 108/109 ms en dos completas y pasaba aislado (15/9). Medir después conserva
  // el umbral real; los funcionales siguen en paralelo y ningún caso del plan se pierde.
  // El trozo lo decide scripts/e2e-shards.mjs por peso medido, no `--shard` de Playwright (que
  // reparte por número de tests y dejaba un trozo con el doble de tiempo que otro, #535). Un trozo
  // sin specs (plan acotado a pocos ficheros) es un verde legítimo: el bucle de abajo lo salta.
  // Rendimiento va en su propio job, con un worker; su shard reparte FICHEROS entre máquinas, nunca entre vecinos.
  const groups = e2eGroups;
  if (part === "e2e-perf" && !groups[0][1].length) console.log("  (el plan no trae specs de rendimiento)");
  const reports = [];
  fs.rmSync(path.join(root, "test-results", "playwright.json"), { force: true });
  for (const [name, selected, extra] of groups) {
    if (!selected.length) continue;
    const reportPath = path.join(root, "test-results", name + ".json");
    fs.rmSync(reportPath, { force: true });
    const env = { ...process.env, MC_E2E_REPORT: reportPath,
      MC_E2E_OUTPUT_DIR: path.join(root, "test-results", name) };
    const args = ["test", "--config=playwright.config.mjs", ...selected, ...extra];
    const started = performance.now();
    const pw = pwCli
      ? spawnSync(process.execPath, [pwCli, ...args], { cwd: root, stdio: "inherit", env })
      : spawnSync("npx", ["playwright", ...args], { cwd: root, stdio: "inherit", env, shell: process.platform === "win32" });
    recordTime(name, started);
    if (pw.status !== 0) { failed = true; console.error("\nFAILED: " + name); }
    try { reports.push(JSON.parse(fs.readFileSync(reportPath, "utf8"))); }
    catch (_) { failed = true; console.error("\nFAILED: falta informe de " + name); }
  }
  if (reports.length) {
    const merged = { ...reports[0], suites: reports.flatMap(r => r.suites), errors: reports.flatMap(r => r.errors || []), stats: { ...reports[0].stats } };
    for (const key of ["duration", "expected", "skipped", "unexpected", "flaky"])
      merged.stats[key] = reports.reduce((sum, r) => sum + (r.stats[key] || 0), 0);
    fs.writeFileSync(path.join(root, "test-results", "playwright.json"), JSON.stringify(merged, null, 2) + "\n");
  }
} else if (plan.e2e === "none" || plan.playwright === false) {
  console.log("\n── playwright-e2e ── (omitido)");
}

// Los tiempos van junto a los resultados, no al repo: sin ellos cada tanda volvía a adivinar
// si el coste era un test, el arranque o la carga de la máquina (feedback 15/9).
const totalMs = Math.round(performance.now() - suiteStarted);
fs.mkdirSync(path.join(root, "test-results"), { recursive: true });
fs.writeFileSync(path.join(root, "test-results", "runner-times.json"), JSON.stringify({
  timezone: process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone,
  totalMs, failed, phases: timings,
}, null, 2) + "\n");
console.log("\n── Duración total: " + (totalMs / 1000).toFixed(1) + " s · etapas más lentas ──");
timings.slice().sort((a, b) => b.ms - a.ms).slice(0, 8).forEach(t =>
  console.log("  " + (t.ms / 1000).toFixed(2) + " s · " + t.name));
process.exit(failed ? 1 : 0);
