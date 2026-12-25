/* REPARTO DE LOS E2E POR PESO (2/12/2026, orden suya: CI de beta ≤20 min, #535).
   `--shard=i/N` de Playwright reparte por NÚMERO de tests en orden alfabético, no por tiempo, y sin
   `fullyParallel` un fichero va entero a un worker. Resultado medido en tres runs seguidos de beta
   (46807165853, 46868171610, 46926841885): el trozo 3/8 tardaba 23 min y el 6/8 11, porque al 3 le
   caían juntos fin04-plan-three-way (14 min) y fin04-rename-note-ack (6 min). Ese trozo era el
   cuello de toda la CI (~24 min). Aquí se reparte por FICHERO y por peso (el mismo LPT de los
   unitarios), y a Playwright se le pasa la lista del trozo en vez de `--shard`.
   Pesos: segundos de worker sumados por fichero, media de los runs 49199511568 y 49287226285
   (14/12/2026; si difieren más de un 15 %, el último; primer-dia y subida-ob, que crecen en la 304,
   medidos en local con 4 workers). Los de la vía rápida, el mayor de los runs 51158290732 y 51147184664
   (22/12/2026): sin ellos el trozo 2/2 se estimó en 229 s y tardaba 385. Los ≥20 s; el resto pesa PESO_E2E_DEFECTO, que es su media.
   Los de las listas de la 360 a la 367, medidos en los runs 51766477428 y 51779955026 (25/12/2026): con el defecto, el
   trozo 2/2 de la 360 se estimó en 298 s, tardaba más de 600 y se cortó sin acabar.
   Un spec nuevo entra con el defecto: la unión de los trozos sigue siendo la suite entera, solo menos
   equilibrada; si uno crece mucho, se añade aquí.
   No se activa `fullyParallel`: hay specs que dependen del orden de sus tests. */
import { trozoUnit } from "./unit-shards.mjs";

export const PESO_E2E_DEFECTO = 9;
export const PESOS_E2E = {
  "e2e/revisar-beta.spec.mjs": 1241,
  "e2e/otra-cuenta.spec.mjs": 944,
  "e2e/fin04-plan-three-way.spec.mjs": 832,
  "e2e/sin-sesion.spec.mjs": 815,
  "e2e/subida-limite.spec.mjs": 564,
  "e2e/deudas-metas-edicion-v4.spec.mjs": 501,
  "e2e/fin04-rename-note-ack.spec.mjs": 376,
  "e2e/sesion-cerrada.spec.mjs": 275,
  "e2e/chat-mover.spec.mjs": 263,
  "e2e/own-transfer-confirm.spec.mjs": 365,
  "e2e/inicio-cargos.spec.mjs": 331,
  "e2e/primer-dia.spec.mjs": 297,
  "e2e/metas-mensual.spec.mjs": 243,
  "e2e/presupuesto-hoja-lectura.spec.mjs": 200,
  "e2e/debt-day-prompt.spec.mjs": 185,
  "e2e/fin36-debt-madrid-month.spec.mjs": 171,
  "e2e/plan-gestionar.spec.mjs": 165,
  "e2e/plan-expense-links.spec.mjs": 165,
  "e2e/invitada-base-de-x.spec.mjs": 155,
  "e2e/tableta-ancho.spec.mjs": 139,
  "e2e/retirada-bancaria.spec.mjs": 139,
  "e2e/botnav-fab-recorte.spec.mjs": 137,
  "e2e/fin28-manual-link-warning.spec.mjs": 134,
  "e2e/savedat-arranque.spec.mjs": 130,
  "e2e/movilidad-categorias.spec.mjs": 128,
  "e2e/inicio-v42.spec.mjs": 127,
  "e2e/plan-native-wave.spec.mjs": 126,
  "e2e/gastos-mes-madrid.spec.mjs": 126,
  "e2e/apuntar-rediseno.spec.mjs": 123,
  "e2e/botnav-indicador.spec.mjs": 121,
  "e2e/banco-logos-ficha.spec.mjs": 117,
  "e2e/ardilla-novedades.spec.mjs": 115,
  "e2e/ardilla-chat.spec.mjs": 186,
  "e2e/fin31-cartera-moneda.spec.mjs": 112,
  "e2e/dos-moviles-convergen.spec.mjs": 109,
  "e2e/invitada-local-apartado.spec.mjs": 106,
  "e2e/asistente-ordenes.spec.mjs": 105,
  "e2e/chat-bajas.spec.mjs": 125,
  "e2e/cartera-inversiones.spec.mjs": 102,
  "e2e/gasolina-taxi.spec.mjs": 96,
  "e2e/bancos-descarga-incompleta.spec.mjs": 91,
  "e2e/lo-descuento-undo.spec.mjs": 89,
  "e2e/hojas-cierre-fondo.spec.mjs": 86,
  "e2e/widget-banco.spec.mjs": 86,
  "e2e/plan-recibos-t5.spec.mjs": 85,
  "e2e/plan-recibos-qa.spec.mjs": 85,
  "e2e/backclose-handover.spec.mjs": 81,
  "e2e/cartera-bienes-toque.spec.mjs": 80,
  "e2e/diseno-240-plan-ajustes.spec.mjs": 74,
  "e2e/plan-cuota-contabilizada.spec.mjs": 74,
  "e2e/recibo-cargo-en-gastos.spec.mjs": 72,
  "e2e/inicio-ciclo-porcentaje.spec.mjs": 71,
  "e2e/nomina-anticipada.spec.mjs": 70,
  "e2e/plan-recibos-t4.spec.mjs": 70,
  "e2e/ux18-preferencias-nube.spec.mjs": 70,
  "e2e/backup-restauracion.spec.mjs": 69,
  "e2e/modo-pruebas.spec.mjs": 66,
  "e2e/deudas-lo-descuento.spec.mjs": 63,
  "e2e/plan-recibos-t3.spec.mjs": 62,
  "e2e/inicio-mes-natural.spec.mjs": 62,
  "e2e/persistencia.spec.mjs": 61,
  "e2e/tour-tutorial.spec.mjs": 59,
  "e2e/sin-red-al-volver.spec.mjs": 59,
  "e2e/pr297-r2-plan-sync.spec.mjs": 58,
  "e2e/plan-recibos-t6.spec.mjs": 55,
  "e2e/lifecycle-inflight.spec.mjs": 53,
  "e2e/cartera-ficha-cuenta.spec.mjs": 52,
  "e2e/dos-moviles-relojes.spec.mjs": 52,
  "e2e/plan-cover.spec.mjs": 51,
  "e2e/cartera-bienes-completo.spec.mjs": 51,
  "e2e/gastos-cajones.spec.mjs": 51,
  "e2e/help-assistant.spec.mjs": 50,
  "e2e/presupuesto-fluido.spec.mjs": 50,
  "e2e/deudas-alargar-plazo.spec.mjs": 50,
  "e2e/subida-ob.spec.mjs": 49,
  "e2e/sync-resumen.spec.mjs": 49,
  "e2e/deudas-plazo-aviso.spec.mjs": 48,
  "e2e/fin25-charge-months.spec.mjs": 48,
  "e2e/gastos-periodo-categorias.spec.mjs": 48,
  "e2e/listas-render.spec.mjs": 48,
  "e2e/invitada-cartera-propia.spec.mjs": 47,
  "e2e/inc1810-deuda-guardar.spec.mjs": 47,
  "e2e/tr-efectivo-total.spec.mjs": 47,
  "e2e/hojas-restar-presupuesto.spec.mjs": 46,
  "e2e/mis-bancos-d1.spec.mjs": 46,
  "e2e/recibos-prueba-desliz.spec.mjs": 45,
  "e2e/recibos-dinero.spec.mjs": 45,
  "e2e/plan-reparto.spec.mjs": 44,
  "e2e/plan-cascada.spec.mjs": 44,
  "e2e/bank-callback-msg.spec.mjs": 43,
  "e2e/fecha-y-cifra-pintadas.spec.mjs": 42,
  "e2e/fin04-recovery.spec.mjs": 42,
  "e2e/inicio-grafica-significado.spec.mjs": 41,
  "e2e/apuntar-teclado-real.spec.mjs": 41,
  "e2e/ronda-f-plan-perfil.spec.mjs": 40,
  "e2e/plan-ola-web.spec.mjs": 40,
  "e2e/recibos-sin-parpadeo.spec.mjs": 39,
  "e2e/cartera-saldo-atras.spec.mjs": 39,
  "e2e/broker-429.spec.mjs": 39,
  "e2e/plan-hojas-anadir.spec.mjs": 38,
  "e2e/conexiones-origen.spec.mjs": 38,
  "e2e/fin04-first-pull.spec.mjs": 37,
  "e2e/plan-recibos-t2.spec.mjs": 36,
  "e2e/gastos-v5-subs.spec.mjs": 36,
  "e2e/inicio-grafica-reservas.spec.mjs": 36,
  "e2e/deudas-tae-descuento.spec.mjs": 35,
  "e2e/deudas-mes-madrid.spec.mjs": 35,
  "e2e/gastos-ayuda-ciclo.spec.mjs": 34,
  "e2e/gastos-v5-secciones.spec.mjs": 34,
  "e2e/gastos-seccion-queda.spec.mjs": 249,
  "e2e/metas-basico.spec.mjs": 34,
  "e2e/plan-altas-hoja.spec.mjs": 33,
  "e2e/h2-account-phases.spec.mjs": 32,
  "e2e/tr-emparejado-automatico.spec.mjs": 32,
  "e2e/gastos-v5.spec.mjs": 32,
  "e2e/apuntar-concepto-teclado.spec.mjs": 32,
  "e2e/plan-recibos-v6.spec.mjs": 31,
  "e2e/recibos-escala-inicio.spec.mjs": 31,
  "e2e/recibos-renombrar.spec.mjs": 31,
  "e2e/bancos-sync-al-entrar.spec.mjs": 30,
  "e2e/inicio-mes-futuro.spec.mjs": 29,
  "e2e/plan-ingresos-recibos.spec.mjs": 29,
  "e2e/plan-deudas-metas-hojas.spec.mjs": 29,
  "e2e/recibos-auditoria-226.spec.mjs": 29,
  "e2e/perfil-simetria.spec.mjs": 29,
  "e2e/cartera-orden-brokers.spec.mjs": 29,
  "e2e/help-preguntar-borde.spec.mjs": 29,
  "e2e/gastos-v5-filtros.spec.mjs": 28,
  "e2e/recibos-gestionar-v6.spec.mjs": 28,
  "e2e/divisas-sin-cambio.spec.mjs": 28,
  "e2e/apuntar-sheet.spec.mjs": 28,
  "e2e/deudas-guardar-feedback.spec.mjs": 28,
  "e2e/inicio-offline.spec.mjs": 28,
  "e2e/swipe-pestanas.spec.mjs": 28,
  "e2e/deudas-archivo.spec.mjs": 26,
  "e2e/recibo-anual-mes.spec.mjs": 26,
  "e2e/rebote-barra-inferior.spec.mjs": 26,
  "e2e/recibos-tres-y-duplicado.spec.mjs": 26,
  "e2e/bancos-historico-filtro.spec.mjs": 25,
  "e2e/importe-sin-recuadro.spec.mjs": 25,
  "e2e/import-hoja.spec.mjs": 25,
  "e2e/gastos-transfer-rename-offline.spec.mjs": 25,
  "e2e/gastos-v5-ciclos.spec.mjs": 25,
  "e2e/datos-dueno-app.spec.mjs": 24,
  "e2e/plan-ahorro.spec.mjs": 24,
  "e2e/recibos-prototipo.spec.mjs": 24,
  "e2e/gastos-fila-salto.spec.mjs": 23,
  "e2e/saldos-sin-bucle.spec.mjs": 23,
  "e2e/plan-cabecera-limpia.spec.mjs": 23,
  "e2e/deudas-amortizar-ficha.spec.mjs": 23,
  "e2e/ahorro-bolsas.spec.mjs": 23,
  "e2e/presupuesto-sin-ahorro.spec.mjs": 22,
  "e2e/ux16-round9-haptics.spec.mjs": 22,
  "e2e/recibos-portada-prototipo.spec.mjs": 22,
  "e2e/inicio-grafica-feedback.spec.mjs": 22,
  "e2e/ajustes-letra.spec.mjs": 22,
  "e2e/gastos-suscripciones-movil.spec.mjs": 22,
  "e2e/gastos-subs-hueco.spec.mjs": 147,
  "e2e/gastos-subs-tiron.spec.mjs": 60,
  "e2e/gastos-suscripciones-deteccion.spec.mjs": 22,
  "e2e/botnav-esconder.spec.mjs": 50,
  "e2e/recompensas-tr.spec.mjs": 22,
  "e2e/plan-scroll-lento.spec.mjs": 22,
  "e2e/perfil-filas-vacias.spec.mjs": 22,
  "e2e/app-vacia.spec.mjs": 37,
  "e2e/deuda-cuota-centimos.spec.mjs": 22,
  "e2e/cartera-uso-inversion.spec.mjs": 21,
  "e2e/gastos-v5-filtro.spec.mjs": 21,
  "e2e/tr-aviso.spec.mjs": 21,
  "e2e/inc1710-reload-fallback-delay.spec.mjs": 20,
  "e2e/sw-red-cortada.spec.mjs": 333,
  "e2e/gastos-calendario-subs.spec.mjs": 307,
  "e2e/tutoriales.spec.mjs": 201,
  "e2e/despensa.spec.mjs": 145,
  "e2e/compartir-perezoso.spec.mjs": 141,
  "e2e/categorias-buscar.spec.mjs": 86,
  "e2e/atras-y-bienvenida.spec.mjs": 31,
  "e2e/recibo-soltar.spec.mjs": 31,
  "e2e/gastos-ficha-ingreso.spec.mjs": 20,
  "e2e/web-version-nueva.spec.mjs": 24,
  "e2e/toque-que-espera.spec.mjs": 23,
  "e2e/informe-mes.spec.mjs": 20,
  "e2e/brokers-perezoso.spec.mjs": 31,
  "e2e/gastos-update-nube.spec.mjs": 210,
};

/** Los specs (rutas «e2e/x.spec.mjs») que le tocan al trozo «i/N». Sin shard, todos. */
export function trozoE2E(specs, shard) {
  return trozoUnit(specs.map((p) => p.replaceAll("\\", "/")), shard, PESOS_E2E, PESO_E2E_DEFECTO);
}

/* WORKERS DE LOS E2E FUNCIONALES EN CI (3/12/2026, CI de beta <15 min). Playwright pone por defecto la
   mitad de los núcleos: en los runners de Actions (4 vCPU) eran 2, y los trozos se iban a 13-19 min
   (run 46990970310) con la máquina medio parada en `waitForTimeout`. Los jobs de e2e ponen
   MC_E2E_WORKERS=4; sin la variable (local) Playwright decide como siempre. Rendimiento NO pasa por
   aquí: se mide con un worker y sin vecinos. */
export function argsWorkersE2E(env = {}) {
  const w = String(env.MC_E2E_WORKERS || "").trim();
  if (!w) return [];
  if (!/^[1-9]\d?$/.test(w)) throw new Error("MC_E2E_WORKERS tiene que ser un entero de 1 a 99 (llegó «" + w + "»)");
  return ["--workers=" + w];
}

/* Ficheros que corren en modo `parallel` (test.describe.configure al principio del spec). Un fichero
   en modo normal va ENTERO a un worker, así que un spec de 14 min (fin04-plan-three-way) era el
   suelo de su trozo hiciera lo que hiciera el resto. Sus tests montan cada uno su propio estado.
   tests/ci-rapida.test.mjs exige que ningún spec más pesado que MAX_SERIE_E2E siga en serie. */
export const E2E_PARALELOS = [
  "e2e/fin04-plan-three-way.spec.mjs",
  "e2e/revisar-beta.spec.mjs",
  "e2e/deudas-metas-edicion-v4.spec.mjs",
  // 12/12/2026: 97 tests en serie que arrancaban hacia la mitad del trozo 5/7 y seguían 5 min con los
  // otros tres workers parados (657 s de reloj con los mismos segundos de worker que el resto).
  "e2e/own-transfer-confirm.spec.mjs",
  // 14/12/2026: pesaba 400 en la tabla, justo en MAX_SERIE_E2E, y en serie hizo 501 s y, con 12 tests
  // más, 914 (runs 49199511568 y 49287226285): el trozo 4/6 acabó 10 min después que el resto.
  "e2e/otra-cuenta.spec.mjs",
  // 23/12/2026: 815 s de worker con sus 12 tests (run 51281330017).
  "e2e/sin-sesion.spec.mjs",
  // 23/12/2026: 564 s de worker con sus 21 tests (run 51282201316).
  "e2e/subida-limite.spec.mjs",
];
export const MAX_SERIE_E2E = 400;

/* RENDIMIENTO EN DOS MÁQUINAS (12/12/2026, CI de beta <15 min). Va con un worker porque con la CPU
   frenada los vecinos falsean la medida (15/9: 108 ms en compañía, menos a solas). Eso se respeta:
   cada trozo es OTRA máquina, sigue con --workers=1 y sin vecinos, y un fichero nunca se parte, así
   que las comparaciones baseline/memo se miden siempre en el mismo sitio. rendimiento-sostenido son
   6,7 de los 10,6 min, de ahí que dos trozos sean el máximo útil. */
export const E2E_PERF_SHARDS = 2;
export const PESOS_PERF = {
  "e2e/rendimiento-sostenido.spec.mjs": 402,
  "e2e/dashboard-memo-profile.spec.mjs": 90,
  "e2e/rendimiento-tabs.spec.mjs": 79,
  "e2e/tr-emparejado-rendimiento.spec.mjs": 33,
  // Desplazamiento del importe y último fotograma en movimiento a CPU ×6.
  "e2e/recibos-suave.spec.mjs": 28,
  // Mide el fundido fotograma a fotograma con CPU ×4. Un navegador vecino puede
  // ocupar más que la parte intermedia entera, incluso cuando el cierre es correcto.
  "e2e/plan-velo-fundido.spec.mjs": 26,
  // Velocidad del scroll y desfase con el pliegue a CPU ×6.
  "e2e/recibos-ver-menos-sube.spec.mjs": 21,
  // Relación de velocidades entre dos pliegues de distinta altura a CPU ×6.
  "e2e/recibos-despliegue-personas.spec.mjs": 18,
  "e2e/rendimiento.spec.mjs": 15,
  "e2e/inicio-v42-rendimiento.spec.mjs": 9,
};
// También miden fotogramas, aunque sus nombres sean los de una función de
// la app. El reparto no debe depender del peso estimado ni del tipo de ruta.
const POR_FOTOGRAMA = new Set([
  "plan-velo-fundido.spec.mjs",
  "recibos-ver-menos-sube.spec.mjs",
  "recibos-suave.spec.mjs",
  "recibos-despliegue-personas.spec.mjs",
]);
export function esPerf(p) {
  const nombre = p.split(/[\\/]/).pop();
  return POR_FOTOGRAMA.has(nombre) ||
    /^(?:tr-emparejado-rendimiento|dashboard-memo-profile|inicio-v42-rendimiento|rendimiento(?:-(?:tabs|sostenido))?)\.spec\.mjs$/.test(nombre);
}
export function trozoPerf(specs, shard) {
  return trozoUnit(specs.map((p) => p.replaceAll("\\", "/")), shard, PESOS_PERF, PESO_E2E_DEFECTO);
}
