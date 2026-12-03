/* REPARTO DE LOS E2E POR PESO (2/12/2026, orden suya: CI de beta ≤20 min, #535).
   `--shard=i/N` de Playwright reparte por NÚMERO de tests en orden alfabético, no por tiempo, y sin
   `fullyParallel` un fichero va entero a un worker. Resultado medido en tres runs seguidos de beta
   (46807165853, 46868171610, 46926841885): el trozo 3/8 tardaba 23 min y el 6/8 11, porque al 3 le
   caían juntos fin04-plan-three-way (14 min) y fin04-rename-note-ack (6 min). Ese trozo era el
   cuello de toda la CI (~24 min). Aquí se reparte por FICHERO y por peso (el mismo LPT de los
   unitarios), y a Playwright se le pasa la lista del trozo en vez de `--shard`.
   Pesos: segundos de worker sumados por fichero en el run 46926841885 (los ≥30 s; el resto pesa
   PESO_E2E_DEFECTO, que es su media). Un spec nuevo entra con el defecto: la unión de los trozos
   sigue siendo la suite entera, solo menos equilibrada; si uno crece mucho, se añade aquí.
   No se activa `fullyParallel`: hay specs que dependen del orden de sus tests. */
import { trozoUnit } from "./unit-shards.mjs";

export const PESO_E2E_DEFECTO = 12;
export const PESOS_E2E = {
  "e2e/fin04-plan-three-way.spec.mjs": 840,
  "e2e/revisar-beta.spec.mjs": 803,
  "e2e/deudas-metas-edicion-v4.spec.mjs": 509,
  "e2e/fin04-rename-note-ack.spec.mjs": 373,
  "e2e/own-transfer-confirm.spec.mjs": 331,
  "e2e/inicio-cargos.spec.mjs": 300,
  "e2e/metas-mensual.spec.mjs": 239,
  "e2e/debt-day-prompt.spec.mjs": 181,
  "e2e/plan-gestionar.spec.mjs": 166,
  "e2e/plan-expense-links.spec.mjs": 161,
  "e2e/fin36-debt-madrid-month.spec.mjs": 161,
  "e2e/retirada-bancaria.spec.mjs": 144,
  "e2e/botnav-fab-recorte.spec.mjs": 139,
  "e2e/fin28-manual-link-warning.spec.mjs": 131,
  "e2e/plan-native-wave.spec.mjs": 124,
  "e2e/savedat-arranque.spec.mjs": 122,
  "e2e/movilidad-categorias.spec.mjs": 121,
  "e2e/gastos-mes-madrid.spec.mjs": 120,
  "e2e/botnav-indicador.spec.mjs": 118,
  "e2e/banco-logos-ficha.spec.mjs": 116,
  "e2e/apuntar-rediseno.spec.mjs": 106,
  "e2e/inicio-v42.spec.mjs": 103,
  "e2e/fin31-cartera-moneda.spec.mjs": 103,
  "e2e/gasolina-taxi.spec.mjs": 93,
  "e2e/widget-banco.spec.mjs": 89,
  "e2e/plan-recibos-qa.spec.mjs": 86,
  "e2e/plan-recibos-t5.spec.mjs": 85,
  "e2e/lo-descuento-undo.spec.mjs": 85,
  "e2e/cartera-bienes-toque.spec.mjs": 80,
  "e2e/cartera-inversiones.spec.mjs": 78,
  "e2e/backclose-handover.spec.mjs": 73,
  "e2e/diseno-240-plan-ajustes.spec.mjs": 72,
  "e2e/plan-recibos-t4.spec.mjs": 71,
  "e2e/ux18-preferencias-nube.spec.mjs": 69,
  "e2e/nomina-anticipada.spec.mjs": 68,
  "e2e/inicio-ciclo-porcentaje.spec.mjs": 68,
  "e2e/bancos-descarga-incompleta.spec.mjs": 66,
  "e2e/modo-pruebas.spec.mjs": 65,
  "e2e/recibo-cargo-en-gastos.spec.mjs": 64,
  "e2e/deudas-lo-descuento.spec.mjs": 64,
  "e2e/plan-recibos-t3.spec.mjs": 61,
  "e2e/plan-cuota-contabilizada.spec.mjs": 60,
  "e2e/pr297-r2-plan-sync.spec.mjs": 58,
  "e2e/inicio-mes-natural.spec.mjs": 58,
  "e2e/tour-tutorial.spec.mjs": 57,
  "e2e/plan-recibos-t6.spec.mjs": 54,
  "e2e/lifecycle-inflight.spec.mjs": 53,
  "e2e/cartera-ficha-cuenta.spec.mjs": 50,
  "e2e/cartera-bienes-completo.spec.mjs": 50,
  "e2e/help-assistant.spec.mjs": 49,
  "e2e/plan-cover.spec.mjs": 48,
  "e2e/listas-render.spec.mjs": 48,
  "e2e/deudas-plazo-aviso.spec.mjs": 48,
  "e2e/fin25-charge-months.spec.mjs": 46,
  "e2e/hojas-restar-presupuesto.spec.mjs": 45,
  "e2e/deudas-alargar-plazo.spec.mjs": 45,
  "e2e/sync-resumen.spec.mjs": 44,
  "e2e/recibos-prueba-desliz.spec.mjs": 44,
  "e2e/inicio-grafica-significado.spec.mjs": 44,
  "e2e/inc1810-deuda-guardar.spec.mjs": 44,
  "e2e/recibos-dinero.spec.mjs": 43,
  "e2e/presupuesto-fluido.spec.mjs": 43,
  "e2e/plan-cascada.spec.mjs": 43,
  "e2e/backup-restauracion.spec.mjs": 42,
  "e2e/fin04-recovery.spec.mjs": 41,
  "e2e/plan-reparto.spec.mjs": 39,
  "e2e/ronda-f-plan-perfil.spec.mjs": 38,
  "e2e/recibos-sin-parpadeo.spec.mjs": 38,
  "e2e/plan-recibos-t2.spec.mjs": 38,
  "e2e/plan-ola-web.spec.mjs": 38,
  "e2e/inicio-grafica-reservas.spec.mjs": 37,
  "e2e/gastos-cajones.spec.mjs": 37,
  "e2e/fin04-first-pull.spec.mjs": 37,
  "e2e/cartera-saldo-atras.spec.mjs": 37,
  "e2e/deudas-tae-descuento.spec.mjs": 35,
  "e2e/plan-hojas-anadir.spec.mjs": 34,
  "e2e/persistencia.spec.mjs": 34,
  "e2e/gastos-v5-subs.spec.mjs": 34,
  "e2e/metas-basico.spec.mjs": 33,
  "e2e/gastos-v5-secciones.spec.mjs": 33,
  "e2e/recibos-escala-inicio.spec.mjs": 32,
  "e2e/plan-altas-hoja.spec.mjs": 32,
  "e2e/gastos-periodo-categorias.spec.mjs": 32,
  "e2e/gastos-ayuda-ciclo.spec.mjs": 32,
  "e2e/tr-emparejado-automatico.spec.mjs": 31,
  "e2e/plan-recibos-v6.spec.mjs": 31,
  "e2e/mis-bancos-d1.spec.mjs": 31,
  "e2e/deudas-mes-madrid.spec.mjs": 31,
  "e2e/recibos-renombrar.spec.mjs": 30,
  "e2e/bancos-sync-al-entrar.spec.mjs": 30,
  "e2e/bancos-historico-filtro.spec.mjs": 30,
  "e2e/apuntar-teclado-real.spec.mjs": 30,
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
];
export const MAX_SERIE_E2E = 400;
