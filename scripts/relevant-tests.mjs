#!/usr/bin/env node
/**
 * QUÉ TESTS CORREN SEGÚN LO TOCADO — el «Run Relevant Tests» de esta casa.
 *
 * En Salesforce eso va por grafo de clases. Aquí no hay grafo: hay un monolito. Un detector
 * automático «este test cubre este fichero» mentiría, y ya nos quemó un guardián dormido
 * (widget-coherente / ob-renombrar, 2026-08-17). Por eso el recorte es POR CARPETAS, el mapa
 * de e2e se mantiene a mano, y si se toca el NÚCLEO (dinero, shell, i18n, el runner) se corre
 * TODO. Promote y `main` no usan esto: ahí la suite entera, siempre.
 *
 * DESDE EL 22/12/2026 EL PUSH A BETA NO USA ESTE RECORTE (orden de Juanjo: menos de 10 minutos). Con
 * `--ci`, un push va por la vía rápida (scripts/beta-rapida.mjs: paquete fijo + lista a mano) y a mano
 * corre la suite entera. El mapa por carpetas queda para uso local (`--git`, `--files`):
 * es la ayuda para escribir esa lista. Tocar 01, 02, 00, 08 u 11 ya no es la suite entera en beta.
 *
 * AGUJERO QUE QUEDA (a propósito, 2026-08-17): el guardián caza un spec HUÉRFANO, no uno
 * MAL COLGADO. Si `gastos-cajones.spec.mjs` se pone bajo `13-hogar.js`, el disco está
 * contento y `beta` sale verde sin haber abierto Gastos. El mapa es a mano porque un
 * detector automático mentiría (un spec cubre a veces varios módulos). Un verde en
 * `beta` ya no pesa lo mismo que un verde en `main`: al promocionar corre la suite entera.
 *
 * Uso:
 *   node scripts/relevant-tests.mjs --files a.md b.md
 *   node scripts/relevant-tests.mjs --git          (diff HEAD~1, local)
 *   node scripts/relevant-tests.mjs --ci           (job «plan» de beta.yml; escribe GITHUB_OUTPUT + plan.json)
 *   node scripts/run-tests.mjs --plan relevant-plan.json
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { UNIT_SHARDS } from "./unit-shards.mjs";
import { planRapido, trabajosRapidos } from "./beta-rapida.mjs";
import { E2E_PERF_SHARDS } from "./e2e-shards.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/** Tocar uno de estos = suite e2e entera. Son el suelo compartido: un cambio aquí no se puede
 *  acotar a una pantalla sin mentir. */
export const CORE = [
  "scripts/verify-selective106.mjs",
  "scripts/beta-source-code.mjs", "scripts/beta-revisions.mjs", "scripts/build-app.mjs", "scripts/load-pure-logic.mjs",
  "src/modules/00-core.js",
  "src/modules/01-i18n.js",
  "src/modules/02-ui-shared.js",
  "src/modules/08-motor-bank.js",
  "src/modules/11-app-main.js",
  "src/shell.html",
  "playwright.config.mjs",
  "scripts/e2e-serve-cierra.cjs",
  // El freno de red de los e2e: si se rompe, o fallan todos o se puede salir a la nube real.
  "scripts/freno-red.mjs",
  "scripts/run-tests.mjs",
  // Deciden qué unitarios corre cada trozo y si el promote/deploy se salta la suite: un fallo aquí
  // es un verde a medias, así que tocarlos pide la suite entera (y deja el plan «completo»).
  "scripts/unit-shards.mjs", "scripts/e2e-shards.mjs", "scripts/suite-verificada.mjs",
  // El plazo de cada paso: si se rompe, un test colgado vuelve a dejar la suite muda sin decir cuál.
  "scripts/paso-con-plazo.mjs",
  // Reparar el guardián de revisión tras un CI fallido no puede publicar la unión
  // pendiente sólo con Node y saltarse sus pantallas (publicador109, 8/10/2026).
  "tests/beta-veredictos.test.mjs",
  // Sella la CSP de lo que se publica: si se equivoca, la app no arranca en ningún móvil. Solo
  // csp.spec la arranca sellada, pero un sellado mal hecho rompe todas las pantallas a la vez.
  "scripts/csp-sellar.mjs",
];

/** REGISTROS DE TESTS: los alcances del panel de beta (8/11/2026). Antes estaban en CORE y casi
 *  cada tanda los toca, así que casi cada beta salía con los 2005 e2e. No son lógica de la app: el
 *  build los lee solo para sellar las huellas del panel «Revisar esta beta». Por eso corren TODOS
 *  los unitarios (beta-revisions los lee al importarse, y casi todos los tests pasan por ahí) y los
 *  e2e que pintan ese panel y sus notas. Lo que sí es código del build (beta-revisions,
 *  beta-source-code, build-app) sigue en CORE. */
export const TEST_REGISTRY = ["scripts/beta-sources.json", "scripts/beta-archives.json"];
export const TEST_REGISTRY_SPECS = [
  "e2e/revisar-beta.spec.mjs", "e2e/beta-panel-reopen.spec.mjs",
  "e2e/inicio-offline.spec.mjs", "e2e/ajustes-versiones.spec.mjs",
];

/**
 * Módulo de UI → specs que lo pintan. Si añades un e2e nuevo, o un módulo nuevo, una línea aquí
 * (o en CROSSCUTTING si no es de una pantalla). El test `relevant-tests` recorre el disco y
 * aborta si un spec se queda fuera: es el mismo agujero que un unitario huérfano.
 * Si un módulo no está ni en CORE ni aquí, el planificador se asusta y corre la suite entera
 * (mejor un minuto de más que un verde ciego).
 */
export const E2E_MAP = [
  ...["src/modules/04-tab-gastos.js", "src/lazy/calendario-subs.js", "src/shell.html"].map(file=>({file,specs:["e2e/cifra-rodillo.spec.mjs"]})),
  // 405: las hojas i547 y la nota de recibo tienen ruta selectiva en cada lector efectivo.
  ...["00-core","01-i18n","11-app-main","14-v4-screens","17-plan-reparto","18-plan-deudas-metas"].map(m=>({file:`src/modules/${m}.js`,specs:["e2e/i547-hojas.spec.mjs"]})),
  {file:"src/shell.html",specs:["e2e/i547-hojas.spec.mjs"]},
  ...["03-tab-dash","04-tab-gastos","11-app-main","17-plan-reparto"].map(m=>({file:`src/modules/${m}.js`,specs:["e2e/despensa-motivo-1299.spec.mjs"]})),
  {file:"src/lazy/despensa-oferta.js",specs:["e2e/despensa-motivo-1299.spec.mjs"]},
  { file: "src/lazy/recibo-pasos.js", specs: ["e2e/plan-403-dias.spec.mjs"] },
  ...["14-v4-screens","08-motor-bank","17-plan-reparto","18-plan-deudas-metas","01-i18n","07-tab-patri-fijos","03-tab-dash","04-tab-gastos"].map(m=>({file: `src/modules/${m}.js`, specs:["e2e/plan-403-dias.spec.mjs"]})),
  // Las pestañas que no se ven se ponen al día aparte y a trozos (`PaginaAparte`, 23/12/2026).
  { file: "src/modules/11-app-main.js", specs: ["e2e/pestanas-aparte.spec.mjs"] },
  // Lo que trae el banco sube al momento, ya guardado (14/12/2026): el efecto vive en 11, lo que apunta en 08
  // y las puertas de la nube (`subirGasto`, `setExpenseRecibo`) en 00.
  // La cuota y la meta, una sola vez por toque: las puertas de la ficha, en 04.
  ...["00-core", "04-tab-gastos", "08-motor-bank", "11-app-main"].map((m) => ({ file: `src/modules/${m}.js`, specs: ["e2e/subida-ob.spec.mjs", "e2e/sin-red-al-volver.spec.mjs"] })),
  // Alta con antiabuso (#826 fila 14): la hoja «revisa tu correo» (10 la pinta, 01 sus textos) y que
  // el captcha apagado (00) no mande token ni cargue Turnstile.
  ...["00-core", "01-i18n", "10-app-components"].map((m) => ({ file: `src/modules/${m}.js`, specs: ["e2e/alta-revisa-correo.spec.mjs"] })),
  // Casilla de términos y privacidad del alta (lista de salida fila 5): sin marcar no se crea cuenta
  // y los dos textos se abren dentro de la app (10 la pinta, 01 sus textos).
  ...["01-i18n", "10-app-components"].map((m) => ({ file: `src/modules/${m}.js`, specs: ["e2e/alta-terminos.spec.mjs"] })),
  // Lo que promete la política de privacidad (#826 filas 15 y 19): el interruptor de telemetría
  // (00 lo lee, 10 lo pinta en Ajustes, 01 sus textos) y que nada viaje a `categorize` sin permiso.
  ...["00-core", "01-i18n", "10-app-components", "04-tab-gastos"].map((m) => ({ file: `src/modules/${m}.js`, specs: ["e2e/privacidad-consentimiento.spec.mjs"] })),
  // Dos móviles con los relojes desfasados 120 s convergen (04/12/2026): la revisión la firma el reloj del
  // móvil que sube (pushState en 00), y el sondeo (11) baja cualquier revisión distinta, aunque sea «anterior».
  { file: "src/modules/00-core.js", specs: ["e2e/dos-moviles-relojes.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/dos-moviles-relojes.spec.mjs"] },
  // La medianoche de Madrid entre los dos relojes (22/12/2026): quién apunta el cierre (02 y 07), cómo se
  // mezcla (00) y qué cuenta como cambio al subir (11).
  ...["00-core", "02-ui-shared", "07-tab-patri-fijos", "11-app-main"].map((m) => ({ file: `src/modules/${m}.js`, specs: ["e2e/dos-moviles-medianoche.spec.mjs"] })),
  // Lo que guarda el calendario de suscripciones con un móvil sin actualizar (23/12/2026): cómo se mezcla (00) y cómo sube (11).
  ...["00-core", "11-app-main"].map((m) => ({ file: `src/modules/${m}.js`, specs: ["e2e/dos-moviles-suscripciones.spec.mjs"] })),
  // Pasar a Traspaso una fila del banco cuya categoría se deduce del comercio (#937, iPhone de su madre):
  // la confirmación vive en `confirmExpenseWithdrawal` (00) y la puerta en la ficha de Gastos (04).
  { file: "src/modules/00-core.js", specs: ["e2e/ios-traspaso-categoria.spec.mjs"] },
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/ios-traspaso-categoria.spec.mjs"] },
  // Edicion moderna #754 (05/12/2026): AeSelect/AeFecha/AeSwipe en 02, Aportacion mensual en 09/10 y Viaje en 19.
  ...["02-ui-shared", "09-tab-debts-goals", "10-app-components", "19-viaje"].map((m) => ({ file: `src/modules/${m}.js`, specs: ["e2e/edicion-moderna.spec.mjs"] })),
  // Ahorro en apartados (26/11/2026): hoja de presupuesto en Inicio (03 y 04), cascada del Plan (17 y 18) y
  // tarjeta de aportaciones en Cartera (09, con la proyección de 06 y la gráfica de 02).
  ...["02-ui-shared", "03-tab-dash", "04-tab-gastos", "06-sync-brokers", "09-tab-debts-goals", "17-plan-reparto", "18-plan-deudas-metas", "01-i18n"]
    .map(function (m) { return { file: "src/modules/" + m + ".js", specs: ["e2e/ahorro-bolsas.spec.mjs", "e2e/presupuesto-sin-ahorro.spec.mjs", "e2e/metas-basico.spec.mjs", "e2e/metas-vacios.spec.mjs", "e2e/metas-diseno.spec.mjs", "e2e/plan-ahorro.spec.mjs"] }; }),
  { file: "src/shell.html", specs: ["e2e/ahorro-bolsas.spec.mjs", "e2e/presupuesto-sin-ahorro.spec.mjs", "e2e/metas-basico.spec.mjs", "e2e/metas-vacios.spec.mjs", "e2e/metas-diseno.spec.mjs", "e2e/plan-ahorro.spec.mjs"] },
  // Plan › barra de reparto, hoja «A dónde va tu sueldo», Deudas y Metas nuevas con ficha, escalera e interruptor
  // «Restar del presupuesto» (motor en 17, pantallas en 18; las listas viven en 09 y la barra en 14).
  // Modo viaje (VIAJE-01): pantalla en 19, puerta en Compartido (10).
  { file: "src/modules/19-viaje.js", specs: ["e2e/viaje.spec.mjs"] },
  // Preguntar el concepto de un Bizum enviado (24/12): cuentas en 08, hoja en 11, textos en 01.
  ...["01-i18n", "08-motor-bank", "11-app-main"].map((m) => ({ file: `src/modules/${m}.js`, specs: ["e2e/bizum-concepto.spec.mjs"] })),
  { file: "src/modules/10-app-components.js", specs: ["e2e/viaje.spec.mjs"] },
  { file: "src/modules/17-plan-reparto.js", specs: ["e2e/plan-reparto.spec.mjs"] },
  // Varios sueldos (21/12/2026): el ciclo empieza en la nómina más antigua y el reparto las suma.
  { file: "src/modules/17-plan-reparto.js", specs: ["e2e/ciclo-varios-sueldos.spec.mjs"] },
  // El límite sugerido (23/12/2026): se calcula en 17 y se ve en la hoja del presupuesto.
  { file: "src/modules/17-plan-reparto.js", specs: ["e2e/presupuesto-fluido.spec.mjs"] },
  // La hoja abierta mientras llega una lectura (23/12/2026): hoja en 04, propuesta en 17, nómina en duda en 08 y lectura en 11.
  ...["04-tab-gastos", "08-motor-bank", "11-app-main", "17-plan-reparto"].map(function (m) { return { file: "src/modules/" + m + ".js", specs: ["e2e/presupuesto-hoja-lectura.spec.mjs"] }; }),
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/ciclo-varios-sueldos.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/ciclo-varios-sueldos.spec.mjs"] },
  // Nómina retrasada en «Mi ciclo» (22/12/2026): lo que resta la hoja del sueldo.
  ...["08-motor-bank", "17-plan-reparto", "18-plan-deudas-metas"].map((m) => ({ file: `src/modules/${m}.js`, specs: ["e2e/dinero-ciclo.spec.mjs"] })),
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-cabecera-cifras.spec.mjs", "e2e/plan-cabecera-limpia.spec.mjs"] },
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/plan-cabecera-cifras.spec.mjs", "e2e/plan-cabecera-limpia.spec.mjs"] },
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/plan-cabecera-limpia.spec.mjs"] },
  // #991: la aportación mensual alimenta el colchón y la Libertad (cálculo en 00/09, ficha en 18, placeholder en 02).
  ...["00-core", "02-ui-shared", "09-tab-debts-goals", "18-plan-deudas-metas"].map((m) => ({ file: `src/modules/${m}.js`, specs: ["e2e/metas-aportacion-enlazada.spec.mjs"] })),
  // Dos móviles y la misma meta (24/12/2026): cuenta y avisos en 00, toast en 11, hojas en 09 y copias en la ficha (18).
  ...["00-core", "09-tab-debts-goals", "11-app-main", "18-plan-deudas-metas"].map((m) => ({ file: `src/modules/${m}.js`, specs: ["e2e/metas-avisos.spec.mjs"] })),
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/plan-hojas-anadir.spec.mjs"] },
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/plan-hojas-anadir.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-hojas-anadir.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/plan-hojas-anadir.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/plan-hojas-anadir.spec.mjs"] },
  // La hoja del presupuesto nace con el Ahorro ya plegado: sin parpadeo al reabrirla (29/11).
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/ahorro-sin-parpadeo.spec.mjs"] },
  // Alta de deuda/meta: subir tras bajar no la cierra; la cifra de Deudas y Metas abre el desglose (29/11).
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/plan-deudas-metas-hojas.spec.mjs"] },
  // Gráfica 1M de Inicio: el último día sin salto por foto atrasada ni por un bien recién dado de alta (30/11/2026).
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/inicio-grafica-1m.spec.mjs"] },
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/plan-deudas-metas-hojas.spec.mjs"] },
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/plan-deudas-metas-hojas.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/plan-deudas-metas-hojas.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/plan-cabecera-cifras.spec.mjs", "e2e/plan-cabecera-limpia.spec.mjs"] },
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/plan-reparto.spec.mjs", "e2e/hojas-restar-presupuesto.spec.mjs"] },
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/plan-reparto.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-reparto.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/plan-reparto.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/plan-reparto.spec.mjs"] },
  // Los importes grandes sin recuadro detrás: hojas de alta/edición (02), recibo y nómina (14) y su CSS (26/11).
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/importe-sin-recuadro.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/importe-sin-recuadro.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/importe-sin-recuadro.spec.mjs"] },
  // La «i» de Plan junto al título y la hoja del sueldo por encima de la barra de gestos (26/11).
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-i-discreta-hoja-inset.spec.mjs"] },
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/plan-i-discreta-hoja-inset.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/plan-i-discreta-hoja-inset.spec.mjs"] },
  { file: "src/modules/17-plan-reparto.js", specs: ["e2e/plan-cascada.spec.mjs"] },
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/plan-cascada.spec.mjs"] },
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/dia-cobro-real.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/dia-cobro-real.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-cascada.spec.mjs"] },
  // Recibos vacío: la tarjeta que abre «A dónde va tu sueldo» (22/12/2026).
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-ahorro-sin-recibos.spec.mjs"] },
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/plan-ahorro-sin-recibos.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/plan-cascada.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/plan-cascada.spec.mjs"] },
  { file: "src/modules/17-plan-reparto.js", specs: ["e2e/plan-cifras-255.spec.mjs"] },
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/plan-cifras-255.spec.mjs"] },
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/plan-cifras-255.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-cifras-255.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/plan-cifras-255.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/plan-cifras-255.spec.mjs"] },
  // H7 (PR #365): con letra Enorme a 360 px el importe de la escalera de una deuda no se parte en dos líneas.
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/deuda-escalera-enorme.spec.mjs"] },
  // 4.26.273: el borde menta del salto a una deuda cuelga de la fila de 18 y lo pone PlanTab (14); el CSS, en el shell.
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/deuda-foco-menta.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/deuda-foco-menta.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/deuda-foco-menta.spec.mjs"] },
  // Informe del mes con vista previa y guardado de verdad (19/11/2026): la hoja vive en AskHost
  // (05), la imagen y el guardado en 02, la entrada en Ajustes (10) y en Inicio (03).
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/informe-vista-previa.spec.mjs", "e2e/informe-mes.spec.mjs"] },
  { file: "src/modules/05-dialogs-inv.js", specs: ["e2e/informe-vista-previa.spec.mjs"] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/informe-vista-previa.spec.mjs", "e2e/ux16-ajustador.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/informe-mes.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/informe-vista-previa.spec.mjs"] },
  // Brókers por conexión (19/11/2026): alta de IBKR/Kraken en su hoja, vista previa de la primera
  // lectura y lo nuevo propuesto sin crearse. La tarjeta vive en 06; el motor, en 05; la sync al
  // abrir, en 11; `cloud.broker*`, en 00; los textos, en 01; la entrada en Conexiones, en 10.
  { file: "src/modules/06-sync-brokers.js", specs: ["e2e/broker-api.spec.mjs"] },
  { file: "src/modules/05-dialogs-inv.js", specs: ["e2e/broker-api.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/broker-api.spec.mjs"] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/broker-api.spec.mjs"] },
  { file: "src/modules/00-core.js", specs: ["e2e/broker-api.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/broker-api.spec.mjs"] },
  // El 429 en las fichas de bróker (s24, 13/12): la ficha en 06, `errTxt` y `cloud.*` en 00, el
  // resumen de «Actualizar inversiones» en 11, la ficha que las monta en 10 y los textos en 01.
  ...["00-core", "01-i18n", "06-sync-brokers", "10-app-components", "11-app-main"]
    .map(function(m){ return { file: "src/modules/" + m + ".js", specs: ["e2e/broker-429.spec.mjs"] }; }),
  // Aviso de datos viejos de inversión (29/11): la fecha sale de `invDatosAtMs` (00) y la pintan
  // Metas (18, con el cálculo en 09) y Cartera (06). Los casos viven en metas-basico y cartera-inversiones.
  { file: "src/modules/00-core.js", specs: ["e2e/metas-basico.spec.mjs", "e2e/cartera-inversiones.spec.mjs"] },
  // Ronda D (18/11/2026): «Para revisar» tocable, deslizar desde el buscador de Gastos, nombres de
  // «Últimos movimientos» sin cortar, dianas de 44 px de pantalla y cifras de Categorías.
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/inicio-gastos-ronda-d.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/inicio-revisar-pospuesto.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/inicio-revisar-pospuesto.spec.mjs"] },
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/inicio-gastos-ronda-d.spec.mjs"] },
  // 4.26.270: el aviso de TR casado a una cuota empareja con el cargo genérico del banco (motor en 08,
  // se ve en la lista de Gastos), y la tarjeta del lector sordo (02, montada en Gastos; textos en 01).
  ...["08-motor-bank", "04-tab-gastos"].map(function (m) { return { file: "src/modules/" + m + ".js", specs: ["e2e/gemelo-cuota.spec.mjs"] }; }),
  ...["02-ui-shared", "04-tab-gastos", "01-i18n"].map(function (m) { return { file: "src/modules/" + m + ".js", specs: ["e2e/tr-sordo-aviso.spec.mjs"] }; }),
  // La pareja de traspaso se decide en el motor y se ve en la cabecera; el destino, en el alta de Plan.
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/gastos-traspaso-propio.spec.mjs", "e2e/gastos-dividendo.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/gastos-traspaso-propio.spec.mjs", "e2e/gastos-dividendo.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/gastos-traspaso-propio.spec.mjs"] },
  // «¿Es la misma nómina?» (23/12/2026): se pregunta en Gastos con el motor de 08; textos en 01 y estilo en el shell.
  ...["src/modules/01-i18n.js", "src/modules/04-tab-gastos.js", "src/modules/08-motor-bank.js", "src/shell.html"].map(function (f) { return { file: f, specs: ["e2e/gastos-misma-nomina.spec.mjs"] }; }),
  // «¿Es tu nómina del día 31, que ha llegado antes?» (26/12/2026): el sí se descuenta en 07 y se ve en las cuatro pantallas.
  ...["01-i18n", "04-tab-gastos", "07-tab-patri-fijos", "08-motor-bank"].map(function (m) { return { file: "src/modules/" + m + ".js", specs: ["e2e/gastos-nomina-adelantada.spec.mjs"] }; }),
  // El pago de la tarjeta de crédito: lo reconoce el motor, y se ve y se responde en Gastos.
  ...["01-i18n", "04-tab-gastos", "08-motor-bank"].map(function (m) { return { file: "src/modules/" + m + ".js", specs: ["e2e/pago-tarjeta.spec.mjs"] }; }),
  // Y en el Hogar, que suma por su cuenta: el motor lo reconoce, 13 lo publica y Compartido lo pinta.
  ...["src/modules/08-motor-bank.js", "src/modules/13-hogar.js", "src/lazy/compartido.js"].map(function (f) { return { file: f, specs: ["e2e/hogar-pago-tarjeta.spec.mjs"] }; }),
  { file: "src/shell.html", specs: ["e2e/inicio-gastos-ronda-d.spec.mjs"] },
  // Inicio 19/11/2026: tocar recibo/movimiento/meta abre su ficha, pulsar largo no selecciona y
  // «Últimos movimientos» con la fila de «Próximos cargos».
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/inicio-tocar-abre.spec.mjs"] },
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/inicio-tocar-abre.spec.mjs"] },
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/inicio-tocar-abre.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/inicio-tocar-abre.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/inicio-tocar-abre.spec.mjs"] },
  // Al bajar en Inicio nada se ve por debajo de la hora y los iconos del móvil (22/12/2026).
  ...["src/shell.html", "src/modules/11-app-main.js"].map(function (f) { return { file: f, specs: ["e2e/inicio-barra-estado.spec.mjs"] }; }),
  // Lo mismo en Cartera, Gastos y Plan (23/12/2026).
  ...["src/shell.html", "src/modules/11-app-main.js"].map(function (f) { return { file: f, specs: ["e2e/barra-estado-pestanas.spec.mjs"] }; }),
  // Ronda de diseño 240 (encargos D y E): resumen de Deudas/Metas, Ajustes con iconos de trazo y sin
  // nada cortado, Perfil en filas y el aviso abajo con Ajustes abierto.
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/diseno-240-plan-ajustes.spec.mjs"] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/diseno-240-plan-ajustes.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/diseno-240-plan-ajustes.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/diseno-240-plan-ajustes.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/diseno-240-plan-ajustes.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/diseno-240-plan-ajustes.spec.mjs"] },
  // Ronda F (19/11): Metas con «Ahorro mensual» = reglas y la aportación al bróker en Inversiones,
  // Perfil sin «@usuario», el ojo en Inicio, Apuntar sin bancos, diálogos con teclado y el aviso ancho.
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/ronda-f-plan-perfil.spec.mjs"] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/bancos-d2.spec.mjs"] },
  { file: "src/modules/06-sync-brokers.js", specs: ["e2e/bancos-d2.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/bancos-d2.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/bancos-d2.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/ronda-f-plan-perfil.spec.mjs", "e2e/plan-ahorro.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/ronda-f-plan-perfil.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/ronda-f-plan-perfil.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/ronda-f-plan-perfil.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/ronda-f-plan-perfil.spec.mjs"] },
  // Mis bancos (1/12): conexiones sin cuentas en Cartera van aparte y fuera «¿Cuadran tus recibos?».
  ...["08-motor-bank", "10-app-components", "14-v4-screens", "01-i18n"]
    .map(function (m) { return { file: "src/modules/" + m + ".js", specs: ["e2e/bancos-sin-cuentas.spec.mjs"] }; }),
  { file: "src/shell.html", specs: ["e2e/bancos-sin-cuentas.spec.mjs"] },
  // Permiso del banco a punto de caducar (2/12): aviso en Cartera, fuera de Mis bancos.
  ...["02-ui-shared", "14-v4-screens", "08-motor-bank", "01-i18n"]
    .map(function (m) { return { file: "src/modules/" + m + ".js", specs: ["e2e/bancos-caduca-aviso.spec.mjs"] }; }),
  { file: "src/shell.html", specs: ["e2e/bancos-caduca-aviso.spec.mjs"] },
  // Renovar un banco vivo sin llegar al final (23/12): qué se dice en Cartera, en el aviso y en Mis bancos.
  ...["00-core", "01-i18n", "02-ui-shared", "08-motor-bank", "10-app-components", "11-app-main"]
    .map(function (m) { return { file: "src/modules/" + m + ".js", specs: ["e2e/bancos-no-renovado.spec.mjs"] }; }),
  { file: "src/shell.html", specs: ["e2e/bancos-no-renovado.spec.mjs"] },
  // Ronda R2 de bancos (18/11): Conexiones como pantalla hija; entrar, salir y volver al origen.
  { file: "src/modules/10-app-components.js", specs: ["e2e/conexiones-origen.spec.mjs", "e2e/mis-bancos-d1.spec.mjs", "e2e/bancos-acordeon.spec.mjs", "e2e/bancos-reconnect.spec.mjs", "e2e/bancos-lista-fresca.spec.mjs", "e2e/brokers-selector.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/conexiones-origen.spec.mjs", "e2e/bancos-reconnect.spec.mjs", "e2e/brokers-selector.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/conexiones-origen.spec.mjs", "e2e/mis-bancos-d1.spec.mjs"] },
  // D1 tras la pasada 3 (19/11): TR, MyInvestor y el CSV de Revolut son filas con su conexión en la
  // ficha, así que sus componentes y la hoja que los lleva caen en las mismas pruebas de la pantalla.
  { file: "src/modules/10-app-components.js", specs: ["e2e/tr-aviso.spec.mjs", "e2e/tr-aprobar-vuelve.spec.mjs", "e2e/revolut-csv-import.spec.mjs"] },
  { file: "src/modules/06-sync-brokers.js", specs: ["e2e/mis-bancos-d1.spec.mjs"] },
  { file: "src/modules/05-dialogs-inv.js", specs: ["e2e/mis-bancos-d1.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/mis-bancos-d1.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/conexiones-origen.spec.mjs", "e2e/mis-bancos-d1.spec.mjs"] },
  // Lectura sola del banco al entrar, con tope (orden del dueño, 16/11/2026): el tope vive en 08,
  // el contador en `cloud.bankSync` (00) y el efecto que la lanza en App (11).
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/bancos-sync-al-entrar.spec.mjs"] },
  { file: "src/modules/00-core.js", specs: ["e2e/bancos-sync-al-entrar.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/bancos-sync-al-entrar.spec.mjs"] },
  // Aprobar TR y volver solo (ronda R1 de bancos, 18/11/2026): espera encadenada, primer plano y aviso.
  { file: "src/modules/06-sync-brokers.js", specs: ["e2e/tr-aprobar-vuelve.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/tr-aprobar-vuelve.spec.mjs"] },
  // Volver de renovar TR relee también su puente (beta 4.26.277): la vuelta vive en 11 y el puente en 06.
  { file: "src/modules/11-app-main.js", specs: ["e2e/tr-renovar-relee.spec.mjs"] },
  { file: "src/modules/06-sync-brokers.js", specs: ["e2e/tr-renovar-relee.spec.mjs"] },
  // Qué entrada de TR está caída, y con botón (24/12): los textos (01), las filas (08), la hoja (10) y los avisos (06, 11).
  ...["01-i18n", "06-sync-brokers", "08-motor-bank", "10-app-components", "11-app-main"]
    .map(function (m) { return { file: "src/modules/" + m + ".js", specs: ["e2e/tr-caducada-cual.spec.mjs", "e2e/tr-entrada-avisos.spec.mjs"] }; }),
  // Efectivo de TR (22/12): quién lo da (08), quién lo pone (00 y 06), y el total y el resultado que se leen (11, 01).
  ...["00-core", "01-i18n", "06-sync-brokers", "08-motor-bank", "11-app-main"]
    .map(function (m) { return { file: "src/modules/" + m + ".js", specs: ["e2e/tr-efectivo-total.spec.mjs"] }; }),
  // La ficha de una cuenta en Cartera lee solo su banco y conserva lo de los demás (beta 4.26.278).
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/cartera-sync-un-banco.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/cartera-sync-un-banco.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/cartera-sync-un-banco.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/cartera-sync-un-banco.spec.mjs"] },
  // Round up y Saveback de TR (16/11/2026): el destino por tipo en Cartera y que la posición suba una vez.
  { file: "src/modules/06-sync-brokers.js", specs: ["e2e/recompensas-tr.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/recompensas-tr.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/recompensas-tr.spec.mjs"] },
  // Un importe de seis cifras con céntimos se teclea entero y cabe (26/12/2026): teclado y hojas en 02, tamaño en el shell.
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/teclado-seis-cifras.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/teclado-seis-cifras.spec.mjs"] },
  // Saldo de una deuda con interés (26/12/2026): la cifra pintada en la ficha, contra el cuadro a mano.
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/deuda-interes.spec.mjs"] },
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/deuda-interes.spec.mjs"] },
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/deuda-interes.spec.mjs"] },
  // «¿Cuánto te falta según tu banco?» (26/12/2026): contestar deja la cifra escrita y «Ahora no» no vuelve.
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/deuda-saldo-banco.spec.mjs"] },
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/deuda-saldo-banco.spec.mjs"] },
  // La última cuota de un plazo se lleva el redondeo (revisión externa 15/11/2026): Recibos y Deudas.
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/deuda-ultima-cuota.spec.mjs"] },
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/deuda-ultima-cuota.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/deuda-ultima-cuota.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/deuda-ultima-cuota.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/deuda-ultima-cuota.spec.mjs"] },
  // Cuota cobrada a trozos (30/11/2026): el motor que ata y suma los trozos (08), la fila de Recibos (14),
  // su texto (01) y lo que queda por pagar en el reparto (17). Inicio (03) y sus totales (11, con la regla
  // `debtCuotaPartes` de 07) dicen la misma cifra pendiente (1/12/2026).
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/cobros-parciales.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibos-centimos.spec.mjs"] },
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/recibos-centimos.spec.mjs"] },
  // Dos recibos del mismo nombre: la ficha del cargo enseña cuál lo paga y deja pasarlo al otro (#937).
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/recibo-homonimo.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibo-homonimo.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibo-homonimo.spec.mjs"] },
  // Soltar o cambiar un recibo que casó solo: aguanta la recarga y Gastos cuadra con el Plan (21/12/2026).
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/recibo-soltar.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibo-soltar.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibo-soltar.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibo-adelantado.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibo-adelantado.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/recibo-adelantado.spec.mjs"] },
  // Deudas lee lo pagado y lo que falta del reparto (17 → 18), con la regla de Recibos (cuadre 4.26.273).
  { file: "src/modules/17-plan-reparto.js", specs: ["e2e/recibos-centimos.spec.mjs"] },
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/recibos-centimos.spec.mjs"] },
  // La última cuota con su ajuste (`debtUltimaAjuste`, 07) es la que dice el aviso de Inicio (cuadre 4.26.273).
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/ultima-cuota-descartar.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/cobros-parciales.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/cobros-parciales.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/cobros-parciales.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/cobros-parciales.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/cobros-parciales.spec.mjs"] },
  { file: "src/modules/17-plan-reparto.js", specs: ["e2e/cobros-parciales.spec.mjs"] },
  // Dos cuentas con la misma clave (R8, 15/11/2026): se separan al cargar y la gráfica no dobla el pasado.
  { file: "src/modules/01-i18n.js", specs: ["e2e/cuentas-clave-repetida.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/cuentas-clave-repetida.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/cuentas-clave-repetida.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/cuentas-clave-repetida.spec.mjs"] },
  // Quitar cualquier cuenta conectada desde su ficha (30/11/2026): el botón vive en 07 y el aviso de reconectar en 10.
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/cartera-quitar-cuenta.spec.mjs"] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/cartera-quitar-cuenta.spec.mjs"] },
  // Alta manual (#1128, 21/12/2026): todos los bancos en el selector y los que ya tiene en gris.
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/cartera-alta-manual-bancos.spec.mjs"] },
  { file: "src/modules/00-core.js", specs: ["e2e/cartera-alta-manual-bancos.spec.mjs"] },
  // «Para inversiones» en la ficha de cuenta (2/12/2026): la opción vive en 07 y el rol en 01; 08 promociona las de Open Banking.
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/cartera-uso-inversion.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/cartera-uso-inversion.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/cartera-uso-inversion.spec.mjs"] },
  // Textos que contradecían la pantalla (auditoría 14/11/2026): portada de Plan sencillo, «libres
  // de» del ciclo, metas en Inicio sencillo, <html lang>, tipo de cambio y candado sin diálogo nativo.
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/textos-claros.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/textos-claros.spec.mjs"] },
  // Diseño 233 (DIS-23/24): franja de banco caído en Inicio y avisos compactos en Cartera.
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/bancos-avisos-compactos.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/bancos-avisos-compactos.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/bancos-avisos-compactos.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/bancos-avisos-compactos.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/bancos-avisos-compactos.spec.mjs"] },
  { file: "src/modules/05-dialogs-inv.js", specs: ["e2e/textos-claros.spec.mjs"] },
  { file: "src/modules/06-sync-brokers.js", specs: ["e2e/textos-claros.spec.mjs"] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/textos-claros.spec.mjs"] },
  // Lote de menores del diseño 235: «‹» único de las subpantallas, X de Pregúntame, bienvenida con
  // un solo botón principal y colores del tema en candado y panel de cuenta.
  { file: "src/modules/10-app-components.js", specs: ["e2e/atras-y-bienvenida.spec.mjs", "e2e/backup-restauracion.spec.mjs", "e2e/exportar-datos.spec.mjs"] },
  { file: "src/modules/00-core.js", specs: ["e2e/exportar-datos.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/exportar-datos.spec.mjs"] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/ingest-url-pwa.spec.mjs"] },
  { file: "src/modules/16-help-assistant.js", specs: ["e2e/atras-y-bienvenida.spec.mjs"] },
  { file: "src/modules/16-help-assistant.js", specs: ["e2e/red-falsa-offline.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/red-falsa-offline.spec.mjs"] },
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/debt-day-prompt.spec.mjs"] },
  // DIS-31 y DIS-11 (15/11/2026): altas de deuda y meta en hoja, y el Gasto/Ingreso como único
  // mando de la ficha. Tocan dinero: comparan lo guardado con lo que dejaba la base.
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/plan-altas-hoja.spec.mjs", "e2e/hojas-restar-presupuesto.spec.mjs", "e2e/inicio-deuda-futura.spec.mjs", "e2e/fin36-debt-madrid-month.spec.mjs"] },
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/gastos-ficha-ingreso.spec.mjs", "e2e/gastos-ficha-importe.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/gastos-ficha-ingreso.spec.mjs", "e2e/gastos-ficha-importe.spec.mjs", "e2e/plan-altas-hoja.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/debt-day-prompt.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/fin25-charge-months.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/fin27-book-charge-month.spec.mjs", "e2e/fin27-balance-reanchor.spec.mjs"] },
  { file: "src/modules/00-core.js", specs: ["e2e/fin04-plan-three-way.spec.mjs", "e2e/pr297-r2-plan-sync.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/fin04-plan-three-way.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/fin04-plan-three-way.spec.mjs"] },
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/fin04-plan-three-way.spec.mjs", "e2e/deudas-ir-suave.spec.mjs"] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/fin04-plan-three-way.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/fin04-plan-three-way.spec.mjs", "e2e/pr297-r2-plan-sync.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/fin28-manual-link-warning.spec.mjs", "e2e/fin04-plan-three-way.spec.mjs", "e2e/deudas-ir-suave.spec.mjs", "e2e/plan-seg-barra.spec.mjs"] },
  // Plan, lote de menores de diseño (15/11): enlazado con fecha, cuotas con céntimos, iconos de deuda y Metas vacía.
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/plan-menores-235.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-menores-235.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/plan-menores-235.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/plan-menores-235.spec.mjs"] },
  // Velo de las hojas de Plan: fundido de entrada y de salida, mismo ritmo que el deslizamiento.
  { file: "src/shell.html", specs: ["e2e/plan-velo-fundido.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/plan-velo-fundido.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-velo-fundido.spec.mjs"] },
  // Filtros, Aportar, aviso de sincronizar, Conectar bróker y ficha de cuenta: tocar fuera baja la hoja, no la quita.
  { file: "src/shell.html", specs: ["e2e/hojas-cierre-fondo.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/hojas-cierre-fondo.spec.mjs"] },
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/hojas-cierre-fondo.spec.mjs"] },
  { file: "src/modules/06-sync-brokers.js", specs: ["e2e/hojas-cierre-fondo.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/hojas-cierre-fondo.spec.mjs"] },
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/hojas-cierre-fondo.spec.mjs"] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/hojas-cierre-fondo.spec.mjs"] },
  // Un compartido enseña tu parte en «Tus recibos» y arriba de Editar, también con el mes pagado entero
  // antes de compartirlo congelado en `soloMes` (feedback 2026-11-28).
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibo-dividido.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/recibo-dividido.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibo-dividido.spec.mjs"] },
  // Recibos sin fotogramas en blanco: capas que nacen/mueren al tocar y carril de pasos (vídeo 7/11).
  { file: "src/shell.html", specs: ["e2e/recibos-sin-parpadeo.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-sin-parpadeo.spec.mjs"] },
  // Recibos: atrás y tirar abajo de la hoja por pasos, botones de un recibo y el teclado de
  // «¿Me lo puedo permitir?» sin recolocar la app (vídeo 8/11).
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/recibos-gestos.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/recibos-gestos.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-gestos.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-gestionar-v6.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibos-gestionar-v6.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/recibos-gestionar-v6.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/recibos-gestionar-v6.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/recibos-gestionar-v6.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/recibos-gestos.spec.mjs"] },
  // «Ya pagados» con el cargo del banco que no lleva el nombre del recibo (queja 8/11/2026).
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibos-ya-pagados-banco.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-ya-pagados-banco.spec.mjs"] },
  // «Cobró distinto» sin el nombre del recibo: se pregunta, no se paga solo (auditoría 9/11, P1-11).
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibos-cobro-distinto.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-cobro-distinto.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/recibos-cobro-distinto.spec.mjs"] },
  // «¿Te llega?» con la cifra justa: la luz sin «recibo» pagada y el recibo ya restado del saldo
  // que no se resta otra vez (ronda 237). La regla vive en 07, 08 y 11; la hoja, en 14.
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/recibos-te-llega-dinero.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibos-te-llega-dinero.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/recibos-te-llega-dinero.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-te-llega-dinero.spec.mjs"] },
  { file: "src/modules/00-core.js", specs: ["e2e/recibos-te-llega-dinero.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/recibos-te-llega-dinero.spec.mjs"] },
  // Dos cuentas de recibos del mismo banco: el neto lo carga una sola (ronda 238). Pintar (00),
  // insumos y cierre (01), quitar cuenta (07), re-anclar (08) y el «Tienes hoy» de Plan (11, 14).
  { file: "src/modules/00-core.js", specs: ["e2e/recibos-238-fijos-dobles.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/recibos-238-fijos-dobles.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/recibos-238-fijos-dobles.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibos-238-fijos-dobles.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/recibos-238-fijos-dobles.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-238-fijos-dobles.spec.mjs"] },
  // Portada como el prototipo: «Ya pagados» en una línea con la letra al 110 %, tres en «Para revisar»,
  // «Todos ›», «¿Y si gasto…?» y «¿Cuánto es?» sin aplastarse (auditoría 9/11). Lo que se mide es CSS.
  // Lo que entra y lo que mueves con el ciclo de un recibo (12/11/2026): sección, ficha y alta.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-ingresos-recibos.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/plan-ingresos-recibos.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/plan-ingresos-recibos.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/plan-ingresos-recibos.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-portada-prototipo.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/recibos-portada-prototipo.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/recibos-portada-prototipo.spec.mjs"] },
  // El mes del día pintado es el del cargo (22/12/2026).
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-mes-del-cargo.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibos-mes-del-cargo.spec.mjs"] },
  // Recibos y Cartera sin nada cortado a 360/393/412 px (auditoría de diseño 237): subfilas por
  // trozos (`mcTrozos`, 07), cuándo bajo el importe, píldoras en fila, leyenda y bienes de Cartera.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-cartera-sin-cortes.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/recibos-cartera-sin-cortes.spec.mjs"] },
  { file: "src/modules/06-sync-brokers.js", specs: ["e2e/recibos-cartera-sin-cortes.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/recibos-cartera-sin-cortes.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/recibos-cartera-sin-cortes.spec.mjs"] },
  // Cartera, «Patrimonio neto»: las deudas en su propia línea bajo la barra (25/12/2026). La leyenda
  // la pintan 14 y el shell; los textos de las deudas salen de 01.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/cartera-deudas-linea.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/cartera-deudas-linea.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/cartera-deudas-linea.spec.mjs"] },
  // Tus recibos de tres en tres, sin «¿Me lo puedo permitir?», el aviso de duplicado y filas compactas (11/11/2026).
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-tres-y-duplicado.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/recibos-tres-y-duplicado.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/recibos-tres-y-duplicado.spec.mjs"] },
  { file: "src/modules/00-core.js", specs: ["e2e/recibos-tres-y-duplicado.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibos-tres-y-duplicado.spec.mjs"] },
  // Prueba gratis, permanencia y filas que se deslizan (decisión del dueño, 10/11/2026): el gesto
  // convive con el carrusel de pestañas (11) y el tirón de sección (02), así que van también ahí.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-prueba-desliz.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/recibos-prueba-desliz.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/recibos-prueba-desliz.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/recibos-prueba-desliz.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/recibos-prueba-desliz.spec.mjs"] },
  // Recibos suave (12/11/2026): pliegues como Personas y sin scroll solo, el teclado de «¿Y si gasto…?» en un
  // movimiento y «Más opciones» sin flash. El toque que ya no sube la hoja a otra capa vive en 02.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-suave.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/recibos-suave.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/recibos-suave.spec.mjs", "e2e/deudas-ir-suave.spec.mjs"] },
  // Los despliegues de Recibos contra Personas por fotograma (12/11, tras la 230): sin hueco y a su velocidad.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-despliegue-personas.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/recibos-despliegue-personas.spec.mjs"] },
  // «Ver menos» de una lista larga sube con el pliegue, y la cifra de «Se te van cada mes» no se queda apagada (13/11).
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-ver-menos-sube.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/recibos-ver-menos-sube.spec.mjs"] },
  // Abrir «¿Te llega?», Tus recibos y «Editar» sin fotogramas largos (10/11/2026): hojas que no apagan
  // la app de detrás, pasos que nacen después y el ensayo en seco, que no puede dejar rastro.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-apertura-ligera.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/recibos-apertura-ligera.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/recibos-apertura-ligera.spec.mjs"] },
  // Apuntar y la ficha de un gasto: velo que se queda los toques y ensayo en seco sin rastro.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/apuntar-ficha-apertura-ligera.spec.mjs"] },
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/apuntar-ficha-apertura-ligera.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/apuntar-ficha-apertura-ligera.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/apuntar-ficha-apertura-ligera.spec.mjs"] },
  // Apuntar escribiendo el concepto con el teclado del sistema (17/11): el campo a la vista, nada bajo
  // la barra de estado y «Listo» pegado al teclado; y la baldosa del banco sin banco elegido.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/apuntar-concepto-teclado.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/apuntar-concepto-teclado.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/apuntar-concepto-teclado.spec.mjs"] },
  // El teclado de Android de verdad (vídeo del 18/11): sube animándose y se puede ocultar sin «Listo».
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/apuntar-teclado-real.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/apuntar-teclado-real.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/apuntar-teclado-real.spec.mjs"] },
  // Caídas de la 4.26.272 (QA con datos reales): Apuntar (+) con letra Pequeña no entra en bucle de filas,
  // y Gastos → Filtros → «Todo» aguanta una deuda archivada que restaba del presupuesto.
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/caidas-273.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/caidas-273.spec.mjs"] },
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/caidas-273.spec.mjs"] },
  { file: "src/modules/17-plan-reparto.js", specs: ["e2e/caidas-273.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/caidas-273.spec.mjs"] },
  // Cerrar Tus recibos de un desliz y seguir hacia otra pestaña sin que el carrusel se desplace de
  // lado (vídeo del dueño, 11/11): el foco que vuelve a «Todos» y el gesto de pestañas.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/tus-recibos-cierre.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/tus-recibos-cierre.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/tus-recibos-cierre.spec.mjs"] },
  { file: "src/modules/06-sync-brokers.js", specs: ["e2e/fin22-cartera-divisa.spec.mjs"] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/fin22-cartera-divisa.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/fin22-cartera-divisa.spec.mjs"] },
  // Cartera con un solo patrón de acciones, filas cuenta/banco y áreas táctiles (lote 235).
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/cartera-acciones.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/cartera-acciones.spec.mjs"] },
  { file: "src/modules/06-sync-brokers.js", specs: ["e2e/cartera-acciones.spec.mjs", "e2e/cartera-inversiones.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/cartera-acciones.spec.mjs", "e2e/cartera-orden-hogar.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/cartera-acciones.spec.mjs"] },
  // Cartera sin «Editar»: el valor a mano se pone tocando la posición y la cuenta se edita en
  // su ficha (16/11/2026). El orden guardado de bloques lo lee 14 con `secOrderOf` (02).
  { file: "src/modules/06-sync-brokers.js", specs: ["e2e/cartera-puertas.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/cartera-puertas.spec.mjs"] },
  { file: "src/modules/05-dialogs-inv.js", specs: ["e2e/cartera-puertas.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/cartera-puertas.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/cartera-orden-hogar.spec.mjs", "e2e/textos-claros.spec.mjs"] },
  // La cifra grande (`useCountUp`) en Inicio, Cartera y «Tus recibos», y la mensualidad de los
  // recibos con importe por cobro (`fixedMonthlyOf`) que leen los totales y Hogar (4.26.150).
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/cifra-sin-cero.spec.mjs", "e2e/recibos-cifra-estable.spec.mjs"] },
  // `useTironSeccion`: el tirón de sección que comparten Plan y Gastos.
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/plan-swipe-segmento.spec.mjs", "e2e/gastos-v5-secciones.spec.mjs", "e2e/gastos-v5-ciclos.spec.mjs"] },
  // Gastos se queda en la sección que se dejó, y cada puerta que viene a ver movimientos acaba en ellos: las puertas viven en todos estos.
  ...["src/modules/00-core.js", "src/modules/02-ui-shared.js", "src/modules/03-tab-dash.js", "src/modules/04-tab-gastos.js", "src/modules/07-tab-patri-fijos.js", "src/modules/10-app-components.js", "src/modules/11-app-main.js", "src/modules/14-v4-screens.js", "src/modules/16-help-assistant.js", "src/lazy/calendario-subs.js", "src/lazy/import-hoja.js", "src/lazy/import-banco.js"].map((file) => ({ file, specs: ["e2e/gastos-seccion-queda.spec.mjs"] })),
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/cifra-sin-cero.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibos-cifra-estable.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/recibos-cifra-estable.spec.mjs"] },
  { file: "src/modules/13-hogar.js", specs: ["e2e/recibos-cifra-estable.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/cifra-sin-cero.spec.mjs", "e2e/recibos-cifra-estable.spec.mjs"] },
  // Meses marcados a mano: la mensualidad de `fixedMonthlyOf` y la vista previa del alta (FIN-20/21).
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibos-meses-a-mano.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-meses-a-mano.spec.mjs", "e2e/recibo-anual-mes.spec.mjs"] },
  // Plan › Recibos v6: tarjeta, «Para revisar», «Por pagar», «Ya pagados» y «¿Cuál es el cargo?».
  // Las cifras y el enlace salen del motor (`planChargesMonth`, `linkFixedPayment`): también lo ata.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-recibos-v6.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/plan-recibos-v6.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/plan-recibos-v6.spec.mjs"] },
  // Recibos como el prototipo (auditoría 216): «Por pagar», chips y filtros de Tus recibos, el ojo
  // (formateadores de 00/01 y su clave en 11), la tecla de borrar dibujada (02) y el tema claro.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-prototipo.spec.mjs"] },
  // El ojo de Ajustes y el total de Inicio, que tapa y enseña los importes (22/12/2026).
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/importes-tapados.spec.mjs"] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/importes-tapados.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/importes-tapados.spec.mjs"] },
  // El total de Inicio dice qué saldo falta y de qué sale si es negativo (22/12/2026): lo pinta 03, la hoja del
  // bien la abre 07 y los saldos que faltan salen de 08 y 11.
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/total-explicado.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/total-explicado.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/total-explicado.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/total-explicado.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/total-explicado.spec.mjs"] },
  { file: "src/modules/00-core.js", specs: ["e2e/recibos-prototipo.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/recibos-prototipo.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/recibos-prototipo.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/recibos-prototipo.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/recibos-prototipo.spec.mjs"] },
  // «¿Cuál es el cargo?» con el cargo pendiente o de mañana: se lista aparte (beta 4.26.210).
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibo-cargo-pendiente.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibo-cargo-pendiente.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/recibo-cargo-pendiente.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/recibo-cargo-pendiente.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/plan-recibos-v6.spec.mjs"] },
  // #796: el cargo enlazado gana la marca de recibo sin esperar al sync (efecto en 11, motor en 08).
  { file: "src/modules/11-app-main.js", specs: ["e2e/recibo-enlazado-sin-sync.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibo-enlazado-sin-sync.spec.mjs"] },
  { file: "src/modules/00-core.js", specs: ["e2e/recibo-enlazado-sin-sync.spec.mjs"] },
  // Tanda 2: avisos nuevos, casos especiales de la ficha, posponer y Pausar. La pausa se lee en
  // el motor (`planChargesMonth`, totales de 11) y en la mezcla con la nube (00-core).
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-recibos-t2.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/plan-recibos-t2.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/plan-recibos-t2.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/plan-recibos-t2.spec.mjs"] },
  { file: "src/modules/00-core.js", specs: ["e2e/plan-recibos-t2.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/plan-recibos-t2.spec.mjs"] },
  // Dinero de Recibos (auditoría 9/11): «Lo pagué de otra forma» vive en el motor (08) y la ficha
  // (14); el día 31 recortado, en `dayIn` (07); los textos, en 01.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-dinero.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibos-dinero.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/recibos-dinero.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/recibos-dinero.spec.mjs"] },
  // Auditoría 226: los pliegues de «Más opciones» (14), Inicio con lo marcado a mano (03 y 08) y
  // buscar por lo que cobra el banco (14).
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-auditoria-226.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibos-auditoria-226.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/recibos-auditoria-226.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/recibos-auditoria-226.spec.mjs"] },
  // Tanda 3: hoja «¿Te llega?». El recorrido es `minWalk` (08) con `pendingWalkEvents` (08, con la
  // pausa y el día de 07) y lo alimenta `totals` (11); la
  // nómina se edita con `patchFlowById` (08) y la hoja tiene su CSS en el shell.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-recibos-t3.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/plan-recibos-t3.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/plan-recibos-t3.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/plan-recibos-t3.spec.mjs"] },
  // La marca de lectura del saldo (`saldoLeidoAt`) la escriben el puente de TR (00 y 06) y el
  // saldo corregido a mano (07): sin ella el recorrido vuelve a restar lo ya cobrado.
  { file: "src/modules/00-core.js", specs: ["e2e/plan-recibos-t3.spec.mjs"] },
  { file: "src/modules/06-sync-brokers.js", specs: ["e2e/plan-recibos-t3.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/plan-recibos-t3.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/plan-recibos-t3.spec.mjs"] },
  // Tanda 4: alta y edición por pasos (14). «Solo este mes / Desde ahora» lo escribe
  // `fixedEditarRecibo` (08) sobre `soloMes`, que leen `occAmountIn`/`dayIn` (07) y viaja en la
  // mezcla de dos móviles (00); `totals` (11) y Gastos (04) piden el importe con su año.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-recibos-t4.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/plan-recibos-t4.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/plan-recibos-t4.spec.mjs"] },
  { file: "src/modules/00-core.js", specs: ["e2e/plan-recibos-t4.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/plan-recibos-t4.spec.mjs"] },
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/plan-recibos-t4.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/plan-recibos-t4.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/plan-recibos-t4.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/plan-recibos-t4.spec.mjs"] },
  // Volver a su día un recibo movido «Solo este mes»: la hoja (14), quien lo escribe (08) y quien lo lee (07).
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibo-vuelve-su-dia.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibo-vuelve-su-dia.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/recibo-vuelve-su-dia.spec.mjs"] },
  // QA de la beta 4.26.200: la hoja por pasos (14, su CSS y el gesto de `useEdgePageClose` en 02),
  // la ficha de una cuota de deuda que lee `debtPaymentState` (08) y los dos simuladores (14 y 08).
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-recibos-qa.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/plan-recibos-qa.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/plan-recibos-qa.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/plan-recibos-qa.spec.mjs"] },
  // La cuota marcada a mano (`debtManual`): se marca en Gastos (04) y viaja/mezcla en 00-core.
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/plan-recibos-qa.spec.mjs"] },
  { file: "src/modules/00-core.js", specs: ["e2e/plan-recibos-qa.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/plan-recibos-qa.spec.mjs"] },
  // Cuota cobrada con unos céntimos de más: la ficha de Recibos (14) la confirma o cambia la cuota con
  // `confirmarCobrosDeuda`/`cambiarCuotaAlCobro` (08), que pasan por `debtEditResult` (09), en es/en/ca (01).
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/deuda-cuota-centimos.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/deuda-cuota-centimos.spec.mjs"] },
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/deuda-cuota-centimos.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/deuda-cuota-centimos.spec.mjs"] },
  // Tanda 5: personas y compartidos. El reparto, «Te deben» y «Lo descuento» viven en 08 (y mueven
  // el recorrido de «¿Te llega?»), la mezcla de dos móviles en 00, la cuota con su descuento en
  // Deudas (09) e Inicio (03), y las hojas en 14.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-recibos-t5.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/plan-recibos-t5.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/plan-recibos-t5.spec.mjs"] },
  { file: "src/modules/00-core.js", specs: ["e2e/plan-recibos-t5.spec.mjs"] },
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/plan-recibos-t5.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/plan-recibos-t5.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/plan-recibos-t5.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/plan-recibos-t5.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/plan-recibos-t5.spec.mjs"] },
  // Préstamo familiar: cuota menor que lo que amortiza + parte de un recibo «Lo descuento» (#937, 10/12/2026).
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/prestamo-familiar-descuento.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/prestamo-familiar-descuento.spec.mjs"] },
  { file: "src/modules/18-plan-deudas-metas.js", specs: ["e2e/prestamo-familiar-descuento.spec.mjs"] },
  // «Lo descuento» que no cuadra (pregunta) y «Baja la deuda al mes» en Editar deuda (1/11/2026).
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/deudas-lo-descuento.spec.mjs"] },
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/deudas-lo-descuento.spec.mjs"] },
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/deudas-tae-descuento.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/deudas-tae-descuento.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/deudas-tae-descuento.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/deudas-tae-descuento.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/deudas-lo-descuento.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/lo-descuento-undo.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/lo-descuento-undo.spec.mjs"] },
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/lo-descuento-undo.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/lo-descuento-undo.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/deudas-lo-descuento.spec.mjs"] },
  { file: "src/modules/05-dialogs-inv.js", specs: ["e2e/deudas-lo-descuento.spec.mjs"] },
  // DIS-26: única puerta para amortizar (en la ficha desde la 242) y su línea viva de cuotas en el diálogo.
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/deudas-amortizar-puerta.spec.mjs"] },
  { file: "src/modules/05-dialogs-inv.js", specs: ["e2e/deudas-amortizar-puerta.spec.mjs"] },
  // El teclado del iPhone va encima de la página: los diálogos con campo suben sobre él (22/12/2026).
  { file: "src/modules/05-dialogs-inv.js", specs: ["e2e/dialogo-teclado.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/dialogo-teclado.spec.mjs"] },
  // Las hojas que se recolocan con el teclado, en los cuatro tamaños de letra: con Pequeña se cortaba «Preguntar» (23/12/2026).
  ...["src/modules/05-dialogs-inv.js", "src/modules/14-v4-screens.js", "src/modules/16-help-assistant.js", "src/shell.html"].map((file) => ({ file, specs: ["e2e/hojas-con-teclado.spec.mjs"] })),
  { file: "src/modules/01-i18n.js", specs: ["e2e/deudas-amortizar-puerta.spec.mjs"] },
  // Ronda 242: «Amortizar ahora» dentro de la ficha (sin botón en la tarjeta, apagado con algo tecleado).
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/deudas-amortizar-ficha.spec.mjs"] },
  { file: "src/modules/05-dialogs-inv.js", specs: ["e2e/deudas-amortizar-ficha.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/deudas-amortizar-ficha.spec.mjs"] },
  // Ronda 242: Apuntar sin banco diario usa el banco del widget (`apuntarBancoReserva`) si su gasto cuenta.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/apuntar-banco-reserva.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/apuntar-banco-reserva.spec.mjs"] },
  // Ronda F: «Nuevo precio» desde Para revisar pregunta por la deuda «Lo descuento» que no cuadra
  // (DIN-10), y el nombre de los recibos entero, sin elipsis, también con letra Enorme (D-03).
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-ronda-f.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/recibos-ronda-f.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/recibos-ronda-f.spec.mjs"] },
  // SEG-10 (ronda F): Hogar con y sin la 0028, regenerar el código y quitar a un miembro.
  { file: "src/modules/13-hogar.js", specs: ["e2e/hogar-endurecido.spec.mjs"] },
  // Hoja «Compartir cartera» de Ajustes (P4): la monta el cajón de Ajustes; su e2e de WebKit va en E2E_IOS.
  // Desde i307 la hoja va aparte (src/lazy): `compartir-perezoso` la abre con y sin red.
  ...["src/modules/19-compartir-datos.js", "src/lazy/compartir-datos.js", "src/modules/15-import-hoja.js", "public/sw.js"].map((file) => ({ file, specs: ["e2e/diseno-240-plan-ajustes.spec.mjs", "e2e/compartir-perezoso.spec.mjs"] })),
  // La red se corta a mitad de una actualización (23/12/2026): el index nuevo no entra sin sus trozos.
  { file: "public/sw.js", specs: ["e2e/sw-red-cortada.spec.mjs", "e2e/web-version-nueva.spec.mjs", "e2e/despensa-ardillas.spec.mjs"] },
  // El enlace del correo lo lee 00-core y lo respeta 12-boot: suelta, cada pieza sale verde (24/12).
  { file: "src/modules/00-core.js", specs: ["e2e/sw-red-cortada.spec.mjs"] },
  // Conversor de monedas (i307): también va aparte; `compartir-perezoso` lo abre sin red y `divisas-sin-cambio` hace cuentas.
  // Motor de categorías de comercios y su catálogo (28/12/2026): viven en _shared para que servidor y app usen la misma fuente.
  { file: "supabase/functions/_shared/categorias_motor.js", specs: ["e2e/apuntar-sugerencia.spec.mjs"] },
  { file: "supabase/functions/_shared/categorias_catalogo.js", specs: ["e2e/apuntar-sugerencia.spec.mjs"] },
  { file: "src/lazy/conversor.js", specs: ["e2e/compartir-perezoso.spec.mjs", "e2e/divisas-sin-cambio.spec.mjs", "e2e/atras-y-bienvenida.spec.mjs"] },
  // Importar el histórico del banco (recorte-312): también va aparte; `compartir-perezoso` lo abre sin red y sin copia.
  { file: "src/lazy/import-banco.js", specs: ["e2e/compartir-perezoso.spec.mjs", "e2e/hist-pagos-mensuales.spec.mjs", "e2e/bancos-historico-filtro.spec.mjs", "e2e/hist-visor.spec.mjs", "e2e/tr-iguales-ordinal.spec.mjs", "e2e/recibo-cargo-en-gastos.spec.mjs", "e2e/ajustes-importaciones.spec.mjs", "e2e/ajustes-puertas.spec.mjs", "e2e/inicio-cargos.spec.mjs"] },
  // Copias automáticas (4.26.317): también van aparte; se listan, se abren y se comparan.
  { file: "src/lazy/copias.js", specs: ["e2e/backup-restauracion.spec.mjs", "e2e/fecha-y-cifra-pintadas.spec.mjs"] },
  // La unión de las metas con la nube (26/12): sin ella no se lee ni se sube nada.
  { file: "src/lazy/metas-nube.js", specs: ["e2e/metas-avisos.spec.mjs", "e2e/fin04-first-pull.spec.mjs", "e2e/backup-restauracion.spec.mjs", "e2e/compartir-perezoso.spec.mjs", "e2e/sw-red-cortada.spec.mjs"] },
  // Actividad, Privacidad y Sugerencias, y el tour guiado (4.26.319): también van aparte.
  { file: "src/lazy/paneles.js", specs: ["e2e/alta-terminos.spec.mjs", "e2e/atras-y-bienvenida.spec.mjs", "e2e/logs-privacidad.spec.mjs", "e2e/sin-candados.spec.mjs"] },
  // «Contar un problema» (orden 69): los dos botones, la cola y quién lo ve.
  ...["src/lazy/paneles.js", "src/modules/04-tab-gastos.js", "src/modules/10-app-components.js", "src/data/avisos-resueltos.json"].map((file) => ({ file, specs: ["e2e/avisos.spec.mjs"] })),
  // La primera apertura y los tutoriales con la ardilla: aparte. La puerta y la fila de Ajustes, en 10; quién se ve, en 11; la hoja de Apuntar que rellena, en 14.
  ...["src/lazy/tutoriales-ardilla.js", "src/lazy/tutoriales-guia.js", "src/lazy/tutoriales-bienvenida.js", "src/lazy/tutoriales-plan.js", "src/lazy/tutoriales-dinero.js", "src/lazy/tutoriales.js"].map((file) => ({ file, specs: ["e2e/tutoriales.spec.mjs", "e2e/tutoriales-gestos.spec.mjs", "e2e/app-vacia.spec.mjs", "e2e/atras-y-bienvenida.spec.mjs", "e2e/primer-dia.spec.mjs", "e2e/alta-terminos.spec.mjs", "e2e/alta-revisa-correo.spec.mjs"] })),
  { file: "src/modules/10-app-components.js", specs: ["e2e/alta-perfil.spec.mjs"] },
  ...["01-i18n", "02-ui-shared", "03-tab-dash", "04-tab-gastos", "06-sync-brokers", "09-tab-debts-goals", "10-app-components", "11-app-main", "14-v4-screens", "15-import-hoja", "16-help-assistant", "18-plan-deudas-metas"].map((m) => ({ file: "src/modules/" + m + ".js", specs: ["e2e/tutoriales.spec.mjs"] })),
  { file: "src/shell.html", specs: ["e2e/tutoriales.spec.mjs"] },
  // «Tus suscripciones» monta el calendario de verdad; «Tus recibos», la hoja del recibo. «Pregúntale a la ardilla» usa el estilo del chat.
  ...["calendario-logica", "calendario-hoja", "calendario-subs", "recibo-pasos", "chat"].map((m) => ({ file: "src/lazy/" + m + ".js", specs: ["e2e/tutoriales.spec.mjs"] })),
  // «Revisar esta beta» (23/12): también va aparte; `compartir-perezoso` la abre sin red la primera vez.
  { file: "src/lazy/panel-beta.js", specs: ["e2e/compartir-perezoso.spec.mjs", "e2e/revisar-beta.spec.mjs", "e2e/beta-panel-reopen.spec.mjs", "e2e/ajustes-versiones.spec.mjs", "e2e/inicio-offline.spec.mjs", "e2e/beta-tirones.spec.mjs"] },
  { file: "src/modules/12-boot.js", specs: ["e2e/beta-tirones.spec.mjs"] },
  // Lo que App no debe rehacer en cada gesto (24/12): Ajustes cerrado y la cifra del widget.
  ...["src/modules/11-app-main.js", "src/modules/10-app-components.js"].map((file) => ({ file, specs: ["e2e/gesto-ligero.spec.mjs"] })),
  // El carrusel va pegado al dedo (26/12): se mueve antes de soltar, un toque lo para, y ni pega tirones al soltar ni salta al llegar.
  { file: "src/modules/11-app-main.js", specs: ["e2e/carrusel-al-dedo.spec.mjs", "e2e/carrusel-sin-temblor.spec.mjs", "e2e/gestos-sin-temblor.spec.mjs"] },
  { file: "src/lazy/carrusel-android.js", specs: ["e2e/carrusel-al-dedo.spec.mjs", "e2e/carrusel-sin-temblor.spec.mjs", "e2e/gestos-sin-temblor.spec.mjs", "e2e/carrusel-scroll-posiciones.spec.mjs"] },
  // Lo demás que sigue al dedo (26/12): hojas, páginas, secciones, filas, perfil y calendario ni saltan al empezar ni se frenan al soltar.
  ...["src/modules/02-ui-shared.js", "src/modules/11-app-main.js", "src/shell.html"].map((file) => ({ file, specs: ["e2e/al-dedo-sin-salto.spec.mjs"] })),
  // La pantalla del viaje y su alta (23/12): aparte; las cuentas siguen en 19-viaje.js.
  { file: "src/lazy/viaje.js", specs: ["e2e/compartir-perezoso.spec.mjs", "e2e/viaje.spec.mjs", "e2e/edicion-moderna.spec.mjs", "e2e/inicio-offline.spec.mjs"] },
  // Compartido por dentro (23/12): el hogar, «Hogar este mes» y los grupos.
  { file: "src/lazy/compartido.js", specs: ["e2e/compartir-perezoso.spec.mjs", "e2e/viaje.spec.mjs", "e2e/edicion-moderna.spec.mjs", "e2e/hogar-endurecido.spec.mjs", "e2e/recibos-gestionar-v6.spec.mjs", "e2e/inicio-offline.spec.mjs"] },
  // «Pregúntame» (23/12): la hoja y sus respuestas; el botón y las cifras siguen en 16.
  { file: "src/lazy/ayuda.js", specs: ["e2e/compartir-perezoso.spec.mjs", "e2e/help-assistant.spec.mjs", "e2e/help-preguntar-borde.spec.mjs", "e2e/hojas-con-teclado.spec.mjs", "e2e/asistente-ordenes.spec.mjs", "e2e/red-falsa-offline.spec.mjs", "e2e/atras-y-bienvenida.spec.mjs", "e2e/ardilla-motor.spec.mjs", "e2e/inicio-offline.spec.mjs"] },
  // La proyección de las inversiones (23/12): se despliega al pie de Cartera › Inversiones.
  { file: "src/lazy/proyeccion.js", specs: ["e2e/compartir-perezoso.spec.mjs", "e2e/cartera-inversiones.spec.mjs", "e2e/fin31-cartera-moneda.spec.mjs"] },
  // Los paneles de bróker de «Mis bancos» (25/12): conectar, leer y revisar; la puerta y los puentes siguen en 06.
  { file: "src/lazy/brokers.js", specs: ["e2e/brokers-perezoso.spec.mjs", "e2e/compartir-perezoso.spec.mjs", "e2e/brokers-selector.spec.mjs", "e2e/brokers-sesion-chip.spec.mjs", "e2e/broker-api.spec.mjs", "e2e/broker-429.spec.mjs", "e2e/bancos-d2.spec.mjs", "e2e/mis-bancos-d1.spec.mjs", "e2e/revolut-csv-import.spec.mjs", "e2e/ibkr-import.spec.mjs", "e2e/degiro-import.spec.mjs", "e2e/tr-aviso.spec.mjs", "e2e/tr-aprobar-vuelve.spec.mjs", "e2e/tr-entrada-avisos.spec.mjs", "e2e/tr-caducada-cual.spec.mjs", "e2e/tr-efectivo-total.spec.mjs", "e2e/tr-renovar-relee.spec.mjs", "e2e/textos-claros.spec.mjs", "e2e/sesion-cerrada.spec.mjs", "e2e/otra-cuenta.spec.mjs"] },
  ...["06-sync-brokers", "10-app-components", "15-import-hoja"].map((m) => ({ file: "src/modules/" + m + ".js", specs: ["e2e/brokers-perezoso.spec.mjs"] })),
  // Añadir y editar un recibo por pasos (25/12); su puerta sigue en 14 y la carga común, en 15.
  { file: "src/lazy/recibo-pasos.js", specs: ["e2e/recibo-pasos-perezoso.spec.mjs", "e2e/compartir-perezoso.spec.mjs", "e2e/plan-recibos-t4.spec.mjs", "e2e/plan-recibos-t5.spec.mjs", "e2e/plan-recibos-t6.spec.mjs", "e2e/recibo-anual-mes.spec.mjs", "e2e/recibo-dividido.spec.mjs", "e2e/recibo-vuelve-su-dia.spec.mjs", "e2e/recibos-renombrar.spec.mjs", "e2e/recibos-prueba-desliz.spec.mjs", "e2e/recibos-meses-a-mano.spec.mjs", "e2e/recibos-tres-y-duplicado.spec.mjs", "e2e/plan-hojas-anadir.spec.mjs", "e2e/recibos-apertura-ligera.spec.mjs"] },
  ...["14-v4-screens", "15-import-hoja"].map((m) => ({ file: "src/modules/" + m + ".js", specs: ["e2e/recibo-pasos-perezoso.spec.mjs"] })),
  // Los pasos para conectar CaixaBank desde un móvil (26/12); la puerta en 08, los toques en 10 y 11, y la carga en 15.
  { file: "src/lazy/banco-pasos.js", specs: ["e2e/banco-pasos.spec.mjs", "e2e/compartir-perezoso.spec.mjs"] },
  ...["08-motor-bank", "10-app-components", "11-app-main", "15-import-hoja"].map((m) => ({ file: "src/modules/" + m + ".js", specs: ["e2e/banco-pasos.spec.mjs"] })),
  // El informe del mes (23/12): la imagen, su vista previa y guardarla; `shareMonthReport`, la entrada, sigue en 02.
  { file: "src/lazy/informe.js", specs: ["e2e/compartir-perezoso.spec.mjs", "e2e/informe-mes.spec.mjs", "e2e/informe-vista-previa.spec.mjs", "e2e/patrimonio-otros-sitios.spec.mjs"] },
  // Lo que se abre de un toque y puede tardar (23/12): la espera y con qué se abre.
  ...["src/lazy/ayuda.js", "src/lazy/informe.js", "src/modules/02-ui-shared.js", "src/modules/15-import-hoja.js", "src/modules/16-help-assistant.js"].map((file) => ({ file, specs: ["e2e/toque-que-espera.spec.mjs"] })),
  // El cajón de Ajustes (26/12/2026) va aparte: `ajustes-perezoso` lo abre con red, sin red y con el trozo cortado.
  ...["src/lazy/ajustes.js", "public/ajustes.js", "src/modules/10-app-components.js"].map((file) => ({ file, specs: ["e2e/ajustes-perezoso.spec.mjs", "e2e/ajustes-puertas.spec.mjs", "e2e/beta-panel-reopen.spec.mjs", "e2e/compartir-perezoso.spec.mjs"] })),
  // La ardilla que se mueve (i312): el motor en una página propia y, dentro de la app, de la carga a su botón.
  ...["src/lazy/ardilla.js", "src/shell.html", "src/modules/03-tab-dash.js", "src/modules/16-help-assistant.js"].map((file) => ({ file, specs: ["e2e/ardilla-motor.spec.mjs"] })),
  // La carga del color del tema (#1185): el fondo, la ardilla oscura en claro y que no cambie nada al llegar a Inicio.
  ...["src/lazy/ardilla.js", "src/shell.html", "src/modules/01-i18n.js"].map((file) => ({ file, specs: ["e2e/splash-temas.spec.mjs"] })),
  // La ardilla vestida de temporada: la temporada se pone en el shell, la cambian Ajustes y la nube, y vuela con el motor.
  ...["src/lazy/ardilla.js", "src/shell.html", "src/modules/01-i18n.js", "src/modules/10-app-components.js", "src/modules/16-help-assistant.js"].map((file) => ({ file, specs: ["e2e/ardilla-temporada.spec.mjs"] })),
  // Y mientras vuela no entra nada pesado: «Novedades», la nube y lo que se deja para un hueco esperan a que se pose (22/12).
  ...["src/lazy/ardilla.js", "src/shell.html", "src/modules/00-core.js", "src/modules/02-ui-shared.js", "src/modules/11-app-main.js"].map((file) => ({ file, specs: ["e2e/ardilla-novedades.spec.mjs"] })),
  // Las tres a la vez, en una apertura normal tras actualizar: el color del tema, el gorro y «Novedades» al posarse.
  ...["src/lazy/ardilla.js", "src/shell.html", "src/modules/00-core.js", "src/modules/01-i18n.js", "src/modules/11-app-main.js", "src/modules/16-help-assistant.js"].map((file) => ({ file, specs: ["e2e/ardilla-juntas.spec.mjs"] })),
  // La despensa: la franja de Inicio con el presupuesto agotado, lo que se guarda al tocar y su animación, que va aparte.
  ...["src/lazy/despensa.js", "src/lazy/despensa-oferta.js", "src/lazy/despensa-gestos.js", "src/shell.html", "src/modules/00-core.js", "src/modules/03-tab-dash.js", "src/modules/08-motor-bank.js", "src/modules/11-app-main.js", "src/modules/17-plan-reparto.js"].map((file) => ({ file, specs: ["e2e/despensa.spec.mjs", "e2e/despensa-banco-pruebas.spec.mjs", "e2e/despensa-ardillas.spec.mjs"] })),
  // El chat de la ardilla: aparte. Sus cifras salen de Inicio (03, 08), Gastos (04) y Recibos (07, 08, 14, 17), y la hoja la abre 16.
  ...["src/lazy/chat.js", "src/lazy/chat-ardilla.js", "src/lazy/chat-cifras.js", "src/lazy/chat-preguntas.js"].map((file) => ({ file, specs: ["e2e/ardilla-chat.spec.mjs", "e2e/help-assistant.spec.mjs", "e2e/asistente-ordenes.spec.mjs", "e2e/ardilla-inicio.spec.mjs"] })),
  // La hoja de encima cuadro a cuadro: la ardilla al asomarse y al irse, y lo que se marca en ella (28/12/2026).
  ...["src/lazy/chat.js", "src/lazy/chat-ardilla.js", "src/lazy/chat-bajas-hoja.js"].map((file) => ({ file, specs: ["e2e/ardilla-hoja-cuadros.spec.mjs"] })),
  ...["src/lazy/ardilla.js", "src/modules/01-i18n.js", "src/modules/02-ui-shared.js", "src/modules/03-tab-dash.js", "src/modules/04-tab-gastos.js", "src/modules/07-tab-patri-fijos.js", "src/modules/08-motor-bank.js", "src/modules/14-v4-screens.js", "src/modules/16-help-assistant.js", "src/modules/17-plan-reparto.js"].map((file) => ({ file, specs: ["e2e/ardilla-chat.spec.mjs"] })),
  // El calendario de suscripciones: aparte; se monta en Gastos, lo apuntado en Recibos sale de Plan y la detección, de 01.
  ...["src/lazy/calendario-logica.js", "src/lazy/calendario-hoja.js", "src/lazy/calendario-subs.js", "src/modules/01-i18n.js", "src/modules/04-tab-gastos.js", "src/modules/08-motor-bank.js", "src/modules/14-v4-screens.js"].map((file) => ({ file, specs: ["e2e/gastos-calendario-subs.spec.mjs", "e2e/gastos-v5-subs.spec.mjs", "e2e/gastos-suscripciones-deteccion.spec.mjs", "e2e/gastos-suscripciones-movil.spec.mjs", "e2e/gastos-subs-hueco.spec.mjs"] })),
  // Los logos: la tabla y sus trazos van aparte; el componente, en 02.
  ...["src/lazy/marcas.js", "src/lazy/marcas-trazos.js", "src/lazy/calendario-hoja.js", "src/lazy/calendario-subs.js", "src/modules/02-ui-shared.js", "src/modules/04-tab-gastos.js"].map((file) => ({ file, specs: ["e2e/gastos-subs-logos.spec.mjs", "e2e/gastos-calendario-subs.spec.mjs"] })),
  // El cobro de la noche del día 1: baja de la nube con la fecha del mes anterior y tiene que caer en el suyo (`diaMadrid`, en 08).
  ...["src/lazy/calendario-logica.js", "src/modules/00-core.js", "src/modules/01-i18n.js", "src/modules/07-tab-patri-fijos.js", "src/modules/08-motor-bank.js", "src/modules/14-v4-screens.js"].map((file) => ({ file, specs: ["e2e/dia-uno.spec.mjs"] })),
  // El recibo del día 1 con el móvil fuera de Madrid: el enlace (08), la marca de la fila (11) y la semana de la ardilla.
  ...["src/modules/00-core.js", "src/modules/08-motor-bank.js", "src/modules/11-app-main.js", "src/lazy/chat-cifras.js", "src/lazy/chat-preguntas.js"].map((file) => ({ file, specs: ["e2e/recibos-husos.spec.mjs"] })),
  // «Ver cuáles han subido»: las cuentas y sus hojas aparte, su puerta en el chat, el modelo del calendario y el aviso, que lo lanza 11.
  ...["src/lazy/chat-bajas.js", "src/lazy/chat-bajas-hoja.js", "src/lazy/chat-bajas-puerta.js", "src/lazy/calendario-logica.js", "src/lazy/calendario-subs.js", "src/modules/01-i18n.js", "src/modules/11-app-main.js"].map((file) => ({ file, specs: ["e2e/chat-bajas.spec.mjs"] })),
  // Lo que se ahorra, a una meta o a la despensa: aparte. Crea la meta como Plan (09) y la despensa solo la cuenta: ahí no escribe nada.
  ...["src/lazy/chat-mover.js", "src/lazy/chat.js", "src/lazy/chat-ardilla.js", "src/lazy/chat-bajas-hoja.js", "src/modules/01-i18n.js", "src/modules/09-tab-debts-goals.js", "src/modules/16-help-assistant.js", "src/modules/17-plan-reparto.js"].map((file) => ({ file, specs: ["e2e/chat-mover.spec.mjs"] })),
  // Tirar hacia abajo desde el calendario cambia de sección; de lado, de mes. El tirón vive en 02.
  ...["src/lazy/calendario-hoja.js", "src/lazy/calendario-subs.js", "src/modules/02-ui-shared.js", "src/modules/04-tab-gastos.js"].map((file) => ({ file, specs: ["e2e/gastos-subs-tiron.spec.mjs"] })),
  // El toque de llegar abajo al entrar en Suscripciones: el borde vive en 02, el cambio de sección en 04 y el alto lo pone el calendario.
  ...["src/lazy/calendario-subs.js", "src/modules/02-ui-shared.js", "src/modules/04-tab-gastos.js"].map((file) => ({ file, specs: ["e2e/gastos-subs-borde.spec.mjs"] })),
  // Las vibraciones de borde de las hojas (empujar ya abajo, poco recorrido, tras cambiar de segmento): el motor vive en 02.
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/hojas-borde.spec.mjs"] },
  // Lo que se despliega o cambia de alto con la pantalla quieta: `Pliega` y `Acomoda` viven en 02 y su CSS en el shell; el resto los usa.
  ...["src/shell.html", "src/modules/02-ui-shared.js", "src/modules/04-tab-gastos.js", "src/modules/06-sync-brokers.js", "src/modules/07-tab-patri-fijos.js", "src/modules/09-tab-debts-goals.js", "src/modules/14-v4-screens.js", "src/modules/18-plan-deudas-metas.js", "src/lazy/brokers.js", "src/lazy/calendario-subs.js", "src/lazy/chat.js"].map((file) => ({ file, specs: ["e2e/hojas-sin-salto.spec.mjs"] })),
  { file: "src/modules/00-core.js", specs: ["e2e/hogar-endurecido.spec.mjs"] },
  // Revisión 237: fecha de fin de una deuda sin plazo contada en céntimos (`debtLeftInfo`).
  { file: "src/modules/09-tab-debts-goals.js", specs: ["e2e/deudas-fin-centimos.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/deudas-lo-descuento.spec.mjs"] },
  // Tanda 6: resumen del mes cerrado (`planRecibosMesCerrado`, 08, sobre `planChargesMonth` y
  // `paymentEvidenceUI`), vista del mes siguiente y primer uso (14, con `rp4VistoEnBanco` sobre
  // `detectSubscriptions` de 01 y el alta por pasos), textos (01) y su CSS en el shell.
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/plan-recibos-t6.spec.mjs"] },
  { file: "src/modules/08-motor-bank.js", specs: ["e2e/plan-recibos-t6.spec.mjs"] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: ["e2e/plan-recibos-t6.spec.mjs"] },
  // «Pasar a Recibos» de Gastos pone el mes de alta (`createdYm`) que lee el resumen.
  { file: "src/modules/04-tab-gastos.js", specs: ["e2e/plan-recibos-t6.spec.mjs"] },
  // La mezcla de las fotos del mes al bajar de la nube vive en `syncFromCloud` (11).
  { file: "src/modules/11-app-main.js", specs: ["e2e/plan-recibos-t6.spec.mjs"] },
  { file: "src/modules/01-i18n.js", specs: ["e2e/plan-recibos-t6.spec.mjs"] },
  { file: "src/shell.html", specs: ["e2e/plan-recibos-t6.spec.mjs"] },
  // Recibos con la escala de letra de Inicio (dueño, 21/11/2026): se compara contra lo computado en Inicio.
  { file: "src/shell.html", specs: ["e2e/recibos-escala-inicio.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/recibos-escala-inicio.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/recibos-escala-inicio.spec.mjs"] },
  { file: "src/modules/02-ui-shared.js", specs: ["e2e/ux16-round9-haptics.spec.mjs", "e2e/ux16-haptics.spec.mjs", "e2e/ux16-round2-haptics.spec.mjs", "e2e/ux16-round3-haptics.spec.mjs", "e2e/ux16-ajustador.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/ux16-round9-haptics.spec.mjs", "e2e/ux16-haptics.spec.mjs", "e2e/ux16-round3-haptics.spec.mjs", "e2e/ux16-ajustador.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/inicio-ciclo-porcentaje.spec.mjs"] },
  // Mi ciclo con tope: el neto sale de 08-motor-bank y se pinta en Inicio (feedback 2026-11-28).
  ...["03-tab-dash", "08-motor-bank"].map((m) => ({ file: `src/modules/${m}.js`, specs: ["e2e/inicio-ciclo-tope.spec.mjs"] })),
  { file: "src/modules/11-app-main.js", specs: ["e2e/ux16-haptics.spec.mjs"] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/ux16-ajustador.spec.mjs", "e2e/ux18-orden-idioma-al-momento.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/ux18-orden-idioma-al-momento.spec.mjs"] },
  // Idioma recibido de nube, paquete externo y edición local mientras llega un pull antiguo.
  { file: "src/modules/01-i18n.js", specs: ["e2e/ux18-preferencias-nube.spec.mjs"] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/ux18-preferencias-nube.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/ux18-preferencias-nube.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/ux18-preferencias-nube.spec.mjs"] },
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/inicio-deuda-futura.spec.mjs", "e2e/fin36-debt-madrid-month.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/widget-banco.spec.mjs", "e2e/inc1710-reload-fallback-delay.spec.mjs"] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/fin04-first-pull.spec.mjs", "e2e/fin04-recovery.spec.mjs", "e2e/savedat-arranque.spec.mjs"] },
  // «Abrir en Cartera ›» de la fila gris de Inversiones: el destino (`goInversiones`) y su marca en Cartera.
  { file: "src/modules/11-app-main.js", specs: ["e2e/gastos-inversion-gris.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/gastos-inversion-gris.spec.mjs"] },
  // Marcar a mano una compra como Inversión: la regla está en 08, la ficha en 04 y la cifra se lee en Cartera.
  ...["04-tab-gastos", "08-motor-bank", "11-app-main"].map((m) => ({ file: `src/modules/${m}.js`, specs: ["e2e/inversion-a-mano.spec.mjs"] })),
  {file:"src/modules/16-help-assistant.js",specs:["e2e/help-assistant.spec.mjs","e2e/help-preguntar-borde.spec.mjs"]},
  // Fecha de Apuntar y de las copias con una sola mayúscula, y «Pregúntame» con la cifra de Inicio: se mira lo pintado.
  ...["src/modules/02-ui-shared.js", "src/modules/03-tab-dash.js", "src/modules/10-app-components.js", "src/modules/14-v4-screens.js",
    "src/modules/16-help-assistant.js", "src/shell.html"].map(function (file) { return { file, specs: ["e2e/fecha-y-cifra-pintadas.spec.mjs"] }; }),
  // Órdenes en «Pregúntame» (#938): intérprete y ejecutor diferidos, y lo que la app les deja (hoja, `set`,
  // `setCat`, la tarjeta de askConfirm y quién tapa a quién en el shell).
  ...["src/lazy/asistente.js", "src/lazy/asistente-ejecutor.js", "src/modules/16-help-assistant.js", "src/modules/11-app-main.js",
    "src/modules/04-tab-gastos.js", "src/modules/05-dialogs-inv.js", "src/modules/08-motor-bank.js", "src/modules/09-tab-debts-goals.js",
    "src/modules/18-plan-deudas-metas.js", "src/modules/01-i18n.js", "src/shell.html"]
    .map(function (file) { return { file, specs: ["e2e/asistente-ordenes.spec.mjs", "e2e/help-assistant.spec.mjs"] }; }),
  // El total cuando falta un saldo, fuera de Inicio (22/12/2026): Cartera, imagen de compartir, hogar y asistente.
  ...["src/modules/02-ui-shared.js", "src/modules/03-tab-dash.js", "src/modules/07-tab-patri-fijos.js", "src/modules/08-motor-bank.js", "src/modules/13-hogar.js", "src/modules/14-v4-screens.js",
    "src/modules/16-help-assistant.js", "src/lazy/asistente.js", "src/lazy/asistente-ejecutor.js"]
    .map(function (file) { return { file, specs: ["e2e/patrimonio-otros-sitios.spec.mjs"] }; }),
  // App vacía (08/12/2026): el vacío de Inicio, Gastos, Plan, Cartera y Apuntar, y que con datos no cambia nada.
  ...["02-ui-shared", "03-tab-dash", "04-tab-gastos", "14-v4-screens", "18-plan-deudas-metas"].map((m) => ({ file: "src/modules/" + m + ".js", specs: ["e2e/app-vacia.spec.mjs"] })),
  ...["02-ui-shared", "03-tab-dash", "10-app-components", "11-app-main", "14-v4-screens"].map((m) => ({ file: "src/modules/" + m + ".js", specs: ["e2e/primer-dia.spec.mjs"] })),
  // Menores de diseño de Inicio (235): ardilla y enlaces de 44 px, movimientos planos, fila de metas,
  // iniciales únicas (Inicio, Perfil, Ajustes), letra de «Pregúntame» y la primera cuenta en vacío.
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/inicio-menores-235.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: ["e2e/inicio-menores-235.spec.mjs"] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/inicio-menores-235.spec.mjs"] },
  { file: "src/modules/16-help-assistant.js", specs: ["e2e/inicio-menores-235.spec.mjs"] },
  // La ardilla de Inicio y su globito de la primera vez (22/12/2026): tamaño, sitio, cuándo sale y cuándo no vuelve.
  ...["03-tab-dash", "16-help-assistant"].map((m) => ({ file: "src/modules/" + m + ".js", specs: ["e2e/ardilla-inicio.spec.mjs"] })),
  { file: "src/modules/03-tab-dash.js", specs: ["e2e/inicio-grafica-reservas.spec.mjs", "e2e/inicio-grafica-1m.spec.mjs", "e2e/inicio-v42.spec.mjs", "e2e/inicio-v42-rendimiento.spec.mjs", "e2e/inicio-grafica-feedback.spec.mjs", "e2e/dashboard-memo-profile.spec.mjs", "e2e/help-assistant.spec.mjs",
    "e2e/listas-render.spec.mjs",
    "e2e/plan-cuota-contabilizada.spec.mjs",

    "e2e/metas-mensual.spec.mjs",
    "e2e/inicio-cargos.spec.mjs",
    // Próximos cargos del mes que viene y «Últimos movimientos» con el filtro de Gastos (31/10/2026).
    "e2e/inicio-traspasos.spec.mjs",
    "e2e/recibo-cargo-en-gastos.spec.mjs",
    "e2e/pulido-vacios.spec.mjs","e2e/inicio-grafica-significado.spec.mjs","e2e/indicador-arco.spec.mjs", "e2e/smoke.spec.mjs", "e2e/informe-mes.spec.mjs",
    "e2e/ultima-cuota-descartar.spec.mjs", "e2e/inicio-offline.spec.mjs", "e2e/presupuesto-fluido.spec.mjs", "e2e/inicio-mes-natural.spec.mjs", "e2e/cartera-parte-mia.spec.mjs", "e2e/cifras-coherentes.spec.mjs"] },
  { file: "src/modules/04-tab-gastos.js", specs: [
    "e2e/own-transfer-confirm.spec.mjs",
    "e2e/gastos-transfer-rename-offline.spec.mjs",
    // Renombrar y cerrar la ficha: la fila no desaparece ni un frame (vídeo 12/11/2026).
    "e2e/gastos-renombrar-sin-parpadeo.spec.mjs",
    "e2e/fin28-manual-link-warning.spec.mjs",
    // Tocar una deuda (Recibos o la fila gris de Gastos) lleva a su tarjeta, a la vista y deslizando.
    "e2e/deudas-ir-suave.spec.mjs",
    "e2e/fin04-rename-note-ack.spec.mjs",
    "e2e/plan-expense-links.spec.mjs",
    "e2e/fin17-confirmed-absorptions.spec.mjs",
    "e2e/fin11-absorption-pending.spec.mjs",
    "e2e/recibos-renombrar.spec.mjs",
    "e2e/gastos-sincronizar-alcance.spec.mjs",
    "e2e/gastos-filtros-sin-cuenta.spec.mjs",
    "e2e/gastos-suscripciones-movil.spec.mjs",
    "e2e/compras-identicas-ids.spec.mjs",
    "e2e/fin15-pendiente-contabilizada.spec.mjs",
    "e2e/fin15-book-preference.spec.mjs",
    "e2e/refund-polarity.spec.mjs",
    "e2e/metas-mensual.spec.mjs",
    "e2e/inicio-cargos.spec.mjs",
    "e2e/retirada-bancaria.spec.mjs",
    "e2e/recibo-cargo-en-gastos.spec.mjs",
    "e2e/gastos-cajones.spec.mjs", "e2e/gastos-concepto.spec.mjs", "e2e/apuntar-sheet.spec.mjs",
    // El bloque «Traspasos · no cuentan» y la portada de Inicio leen `gxPlegada`/`gastosDePortada`.
    "e2e/inicio-traspasos.spec.mjs",
    "e2e/categoria-elegida.spec.mjs",
    // #817 subcategorías: fila de subs en Apuntar/Modificar, etiqueta de la fila y desglose en Categorías.
    "e2e/subcategorias-817.spec.mjs",
    // #860: «Todas las categorías» al pie de Categorías abre el catálogo entero.
    "e2e/f860d-catalogo.spec.mjs",
    // Buscar una categoría escribiendo, también las de dentro, en Apuntar, Modificar y el catálogo.
    "e2e/categorias-buscar.spec.mjs",
    "e2e/gastos-diario-filtro.spec.mjs", "e2e/gastos-cabecera-bancos.spec.mjs", "e2e/gastos-orden.spec.mjs", "e2e/comision-devuelta.spec.mjs",
    "e2e/gastos-categorias-presupuesto.spec.mjs", "e2e/gastos-periodo-categorias.spec.mjs", "e2e/gastos-suelta-filas.spec.mjs",
    "e2e/gastos-deudas.spec.mjs", "e2e/cartera-ficha-cuenta.spec.mjs", "e2e/presupuesto-fluido.spec.mjs",
    "e2e/gastos-ayuda-ciclo.spec.mjs", "e2e/gastos-mes-madrid.spec.mjs",
    // Gastos v5: cifra viva = Inicio, mes cerrado sin límite, filas grises, sin perder filas, Mi ciclo.
    "e2e/gastos-v5.spec.mjs",
    // El exceso sobre el límite: el mismo en Gastos (también en Balance), Inicio y el widget.
    "e2e/cifras-coherentes.spec.mjs",
    // Gastado: 80 en Gastos, Inicio y Plan, también en Mi ciclo.
    "e2e/gastado-paridad.spec.mjs",
    // Gastos v5 tanda 2: secciones, tirón con un solo toque, Categorías y Suscripciones como antes.
    "e2e/gastos-v5-secciones.spec.mjs",
    // Diseño 235 (lote de menores): secciones otra vez en iconos (16/11), «hasta el N» en menta, Categorías con
    // céntimos, el vacío con sus dos puertas y el importe «12,50» de la ficha Modificar.
    "e2e/gastos-menores-235.spec.mjs",
    // Gastos v5 tanda 3: tocar una categoría filtra (píldora, cifra de la categoría, meses fijos) y
    // el límite por pulsación larga o por el chip del filtro, la misma hoja.
    "e2e/gastos-v5-filtro.spec.mjs",
    // Gastos v5 tanda 4: Suscripciones como bandeja, su ficha, la «i» y las tres acciones.
    "e2e/gastos-v5-subs.spec.mjs",
    // Diseño 237 (P1-3/P1-6): con un extracto realista solo salen las suscripciones de verdad
    // (ni súper, ni gasolina, ni bar, ni deuda), la cifra es lo que pesan al mes y a 360 no se corta nada.
    "e2e/gastos-suscripciones-deteccion.spec.mjs",
    // Gastos v5 tanda 5: la hoja de Filtros definitiva (cuatro apartados, «Ver N», Restablecer, «Las N»).
    "e2e/gastos-v5-filtros.spec.mjs",
    // «Es aportación a la meta X»: ficha, fila gris de Metas, cifra sin ella y progreso en Plan.
    "e2e/gastos-meta-aportacion.spec.mjs",
    // Fila gris de Inversiones: aportaciones a brókers con su destino, cifras iguales y «Abrir en Cartera».
    "e2e/gastos-inversion-gris.spec.mjs",
    // Gastos v5 tanda 6: fin de lista sin hueco, fila de ciclos en Mi ciclo, tirón desde abajo en
    // una sección vacía y la cifra de lo filtrado.
    "e2e/gastos-v5-ciclos.spec.mjs",
    // «Lagazo guapo» (25/10): con cientos de filas bajadas solo se pintan los días de cerca, y la
    // paginación sigue llegando a «Hasta aquí».
    "e2e/gastos-lista-ligera.spec.mjs",
    // Vídeo del 26/10: un fling largo en Movimientos ya no se estrella en «Cargando más…».
    "e2e/gastos-fling-sin-tope.spec.mjs",
    // Rechazo de la 173: tocar un mes o un ciclo de la fila deja SU primer día bajo la cabecera.
    "e2e/gastos-fila-salto.spec.mjs",
    // Ordenar con pulsación larga no se come el desliz hacia Plan, el toque ni el scroll (15/11).
    "e2e/gastos-pulsacion.spec.mjs",
    // Diseño 233 (DIS-13/14): la fila sin fecha, banco solo si hay varios y sin asa.
    "e2e/gastos-fila.spec.mjs",
    // Apuntes iguales de TR por el cableado real: filas en Gastos, «Es el mismo» desde la ficha.
    "e2e/tr-iguales-ordinal.spec.mjs",
    "e2e/tr-emparejado-automatico.spec.mjs",
    "e2e/tr-emparejado-rendimiento.spec.mjs",
  ] },
  { file: "src/modules/05-dialogs-inv.js", specs: [
    "e2e/modo-pruebas.spec.mjs",
    "e2e/help-assistant.spec.mjs",
    "e2e/cartera-inversiones.spec.mjs", "e2e/brokers-selector.spec.mjs",
    // El motor común de importación vive aquí: Revolut, DEGIRO e IBKR por fichero (18/11).
    "e2e/revolut-csv-import.spec.mjs", "e2e/degiro-import.spec.mjs", "e2e/ibkr-import.spec.mjs",
  ] },
  { file: "src/modules/10-app-components.js", specs: ["e2e/degiro-import.spec.mjs", "e2e/ibkr-import.spec.mjs"] },
  { file: "src/modules/06-sync-brokers.js", specs: [
    "e2e/degiro-import.spec.mjs", "e2e/ibkr-import.spec.mjs",
    "e2e/fin31-cartera-moneda.spec.mjs",
    "e2e/cartera-orden-brokers.spec.mjs",
    "e2e/cartera-inversiones.spec.mjs", "e2e/brokers-selector.spec.mjs", "e2e/revolut-csv-import.spec.mjs",
    "e2e/tr-aviso.spec.mjs",
  ] },
  { file: "src/modules/08-motor-bank.js", specs: [
    "e2e/fin36-debt-madrid-month.spec.mjs",
    "e2e/h2-account-phases.spec.mjs",
    "e2e/plan-expense-links.spec.mjs",
    "e2e/inicio-deuda-futura.spec.mjs",
    "e2e/metas-mensual.spec.mjs",
    "e2e/nomina-anticipada.spec.mjs",
    "e2e/recibo-cargo-en-gastos.spec.mjs",
    "e2e/help-assistant.spec.mjs",
    "e2e/hist-pagos-mensuales.spec.mjs", "e2e/bancos-historico-filtro.spec.mjs",
    "e2e/bancos-quitar-pending.spec.mjs", "e2e/gastos-deudas.spec.mjs", "e2e/gastos-meta-aportacion.spec.mjs",
    "e2e/bank-callback-msg.spec.mjs", "e2e/bancos-hueco-sync.spec.mjs", "e2e/plan-gestionar.spec.mjs",
    "e2e/bancos-descarga-incompleta.spec.mjs",
    "e2e/plan-cover.spec.mjs",
  ] },
  { file: "src/modules/07-tab-patri-fijos.js", specs: [
    "e2e/fixed-ispaidin.spec.mjs",
    "e2e/savedat-arranque.spec.mjs",
    "e2e/fin36-debt-madrid-month.spec.mjs",
    "e2e/cartera-saldo-atras.spec.mjs",
    "e2e/h2-account-phases.spec.mjs",
    "e2e/cartera-bienes-completo.spec.mjs",
    "e2e/cartera-bienes-toque.spec.mjs",
    "e2e/plan-cuota-contabilizada.spec.mjs",
    "e2e/listas-render.spec.mjs", "e2e/bancos-acordeon.spec.mjs", "e2e/bancos-reconnect.spec.mjs",
    "e2e/bancos-historico-filtro.spec.mjs", "e2e/cartera-ficha-cuenta.spec.mjs",
    "e2e/bancos-lista-fresca.spec.mjs",
    "e2e/cartera-orden-cuentas.spec.mjs", "e2e/ux18-orden-idioma-al-momento.spec.mjs",
    "e2e/efectivo-apuntar.spec.mjs",
    // Parte mía de una cuenta: la ficha, Liquidez y el patrimonio de Inicio (14/10).
    "e2e/cartera-parte-mia.spec.mjs",
  ] },
  { file: "src/modules/09-tab-debts-goals.js", specs: [
    "e2e/gastos-meta-aportacion.spec.mjs",
    "e2e/fin36-debt-madrid-month.spec.mjs",
    "e2e/deudas-mes-madrid.spec.mjs",
    "e2e/deudas-alargar-plazo.spec.mjs",
    "e2e/deudas-plazo-aviso.spec.mjs",
    "e2e/deuda-globo.spec.mjs",
    "e2e/deudas-metas-edicion-v4.spec.mjs",
    "e2e/deudas-guardar-feedback.spec.mjs",
    "e2e/inc1810-deuda-guardar.spec.mjs",
    "e2e/inicio-deuda-futura.spec.mjs",
    "e2e/metas-mensual.spec.mjs",
    "e2e/listas-render.spec.mjs", "e2e/plan-swipe-segmento.spec.mjs", "e2e/pulido-numpad.spec.mjs",
    "e2e/plan-ahorro.spec.mjs", "e2e/deudas-archivo.spec.mjs",
  ] },
  { file: "src/modules/10-app-components.js", specs: [
    "e2e/inc1710-reload-fallback-delay.spec.mjs",
    "e2e/backup-restauracion.spec.mjs",
    "e2e/logs-privacidad.spec.mjs",
    "e2e/help-assistant.spec.mjs",
    "e2e/cartera-inversiones.spec.mjs",
    "e2e/inicio-offline.spec.mjs",
    "e2e/modo-inicial.spec.mjs", "e2e/sin-candados.spec.mjs",
    "e2e/profile-anim.spec.mjs", "e2e/perfil-simetria.spec.mjs", "e2e/delete-account.spec.mjs",
    "e2e/revisar-beta.spec.mjs", "e2e/beta-panel-reopen.spec.mjs", "e2e/ajustes-versiones.spec.mjs", "e2e/ajustes-letra.spec.mjs", "e2e/widget-banco.spec.mjs", "e2e/ajustes-importaciones.spec.mjs",
    "e2e/tour-tutorial.spec.mjs", "e2e/modo-pruebas.spec.mjs", "e2e/tr-aviso.spec.mjs",
    "e2e/presupuesto-bancos.spec.mjs", "e2e/quitar-banco.spec.mjs",
    "e2e/bancos-quitar-pending.spec.mjs", "e2e/bancos-hueco-sync.spec.mjs",
    "e2e/hist-pagos-mensuales.spec.mjs",
    "e2e/recibo-cargo-en-gastos.spec.mjs",
    "e2e/bancos-historico-filtro.spec.mjs",
    "e2e/hist-visor.spec.mjs", "e2e/plan-gestionar.spec.mjs",
    // El histórico da por apuntado lo contestado «es el mismo» (lápida o vínculo).
    "e2e/tr-iguales-ordinal.spec.mjs",
    // Diseño 233 (DIS-40): cada entrada de Ajustes abre lo suyo y el buscador las encuentra.
    "e2e/ajustes-puertas.spec.mjs",
    // Notificaciones rehecha (16/11): cada interruptor sigue guardando su clave y el permiso abre Android.
    "e2e/ajustes-notificaciones.spec.mjs",
    // Sin sesión Ajustes no tenía por dónde entrar (iPad, 08/12): fila «Iniciar sesión» y su login.
    "e2e/ajustes-entrar.spec.mjs",
  ] },
  { file: "src/modules/11-app-main.js", specs: ["e2e/ajustes-entrar.spec.mjs"] },
  { file: "src/modules/12-boot.js", specs: ["e2e/sw-red-cortada.spec.mjs", "e2e/web-version-nueva.spec.mjs", "e2e/splash.spec.mjs", "e2e/smoke.spec.mjs", "e2e/csp.spec.mjs"] },
  { file: "src/modules/13-hogar.js", specs: ["e2e/cartera-orden-hogar.spec.mjs"] },
  { file: "src/modules/14-v4-screens.js", specs: [ "e2e/fin31-cartera-moneda.spec.mjs", "e2e/ux16-ajustador.spec.mjs", "e2e/ux16-round9-haptics.spec.mjs",
    "e2e/plan-ola-web.spec.mjs",
    "e2e/plan-native-wave.spec.mjs",
    // Un solo candidato a scroller raíz con Gestionar abierto: sin eso no hay ola nativa.
    "e2e/ola-root.spec.mjs",
    "e2e/plan-expense-links.spec.mjs",
    "e2e/recibos-renombrar.spec.mjs",
    "e2e/cartera-bienes-completo.spec.mjs",
    "e2e/cartera-bienes-toque.spec.mjs",
    "e2e/inicio-cargos.spec.mjs",
    "e2e/help-assistant.spec.mjs",
    "e2e/pulido-apuntar.spec.mjs", "e2e/pulido-numpad.spec.mjs",
    "e2e/apuntar-sheet.spec.mjs", "e2e/apuntar-doble-toque.spec.mjs", "e2e/apuntar-sugerencia.spec.mjs", "e2e/listas-render.spec.mjs", "e2e/plan-swipe-segmento.spec.mjs",
    "e2e/cartera-inversiones.spec.mjs", "e2e/cartera-orden-hogar.spec.mjs",
    "e2e/efectivo-apuntar.spec.mjs", "e2e/cartera-ficha-cuenta.spec.mjs", "e2e/plan-gestionar.spec.mjs",
    "e2e/plan-cover.spec.mjs", "e2e/perfil-filas-vacias.spec.mjs", "e2e/perfil-sin-datos-banco.spec.mjs",
    // Bajar despacio desde el tope de Plan: el contenido no salta por delante del dedo (13/10).
    "e2e/plan-scroll-lento.spec.mjs",
    "e2e/cartera-parte-mia.spec.mjs",
  ] },
  ...["src/modules/15-import-hoja.js", "src/lazy/import-hoja.js"].map((file) => ({ file, specs: ["e2e/import-hoja.spec.mjs", "e2e/import-docx-pdf.spec.mjs"] })),
  // Sesión de bróker caducada (29/11): estado en 06, la píldora en 02, dónde va en 14 y 07, quién
  // la enciende en 11, la ficha a la que lleva en 10, los textos en 01 y el estilo en el shell.
  ...["01-i18n", "02-ui-shared", "06-sync-brokers", "07-tab-patri-fijos", "10-app-components", "11-app-main", "14-v4-screens"]
    .map(function(m){ return { file: "src/modules/" + m + ".js", specs: ["e2e/brokers-sesion-chip.spec.mjs", "e2e/quitar-banco.spec.mjs"] }; }),
  { file: "src/shell.html", specs: ["e2e/brokers-sesion-chip.spec.mjs"] },
];

/** Specs que no son de una pantalla: persistencia, swipes, frames. Si se toca CUALQUIER
 *  módulo de src (no el núcleo: ese ya dispara todo), van con el recorte. */
export const CROSSCUTTING = [
  // El freno de red: ningún navegador de pruebas sale de este PC, con service worker o sin él.
  "e2e/freno-red.spec.mjs",
  // Otra cuenta en el mismo móvil (13/12): el dinero de una no se ve ni sube en la otra, venga de donde venga el cambio.
  "e2e/otra-cuenta.spec.mjs",
  // El enlace de «recuperar contraseña» (23/12): lo pierde cualquier cosa que retrase el arranque o se ponga delante.
  "e2e/nueva-contrasena.spec.mjs",
  // La sesión se cierra desde fuera (22/12): lo apuntado, corregido y borrado sin ella sigue al entrar, una vez.
  "e2e/sesion-cerrada.spec.mjs",
  "e2e/sin-sesion.spec.mjs",
  /* Reposo tras cargar (14/11): dos filas de saldo con la misma clave dejaban la app renderizando
     sin parar. Un bucle así puede nacer en cualquier módulo, no en una pantalla. */
  "e2e/saldos-sin-bucle.spec.mjs",
  /* Diccionarios fuera del index (recorte-lang 12/12): si es.json no llega sin red, TODA la app
     sale en claves crudas. Lo rompe el SW, el arranque o cualquier t() al cargar un módulo. */
  "e2e/arranque-offline-idiomas.spec.mjs",
  /* Cartera vacía en las cuatro pestañas y Plan completo, es/en/ca: sin NaN ni claves crudas (22/12/2026). */
  "e2e/pantallas-vacias.spec.mjs",
  "e2e/tr-monthly-invest-confirm.spec.mjs",
  "e2e/inicio-mes-futuro.spec.mjs",
  "e2e/backclose-handover.spec.mjs", "e2e/botnav-indicador.spec.mjs",
  "e2e/auth-disposal.spec.mjs", "e2e/lifecycle-listeners.spec.mjs",
  "e2e/botnav-fab-recorte.spec.mjs",
  "e2e/bank-merchant-category.spec.mjs",
  "e2e/gasolina-taxi.spec.mjs",
  "e2e/movilidad-categorias.spec.mjs",
  "e2e/categoria-coche.spec.mjs",
  "e2e/categorias-794.spec.mjs",
  "e2e/categoria-belleza.spec.mjs",
  "e2e/subcategorias-817.spec.mjs",
  "e2e/f860d-catalogo.spec.mjs",
  "e2e/categorias-buscar.spec.mjs",
  "e2e/divisas-sin-cambio.spec.mjs",
  "e2e/fixtures-news.spec.mjs",
  "e2e/persistencia.spec.mjs",
  "e2e/lifecycle-inflight.spec.mjs",
  "e2e/sync-pull-refresco.spec.mjs",
  /* Dos móviles con la misma cuenta (03/12): que B vea lo de A sin reiniciar depende del sondeo
     de la revisión y de la fusión a tres vías del estado, no de una pantalla. */
  "e2e/dos-moviles-convergen.spec.mjs",
  /* Que un cambio salga del móvil antes de que Android lo congele, y se repita si falló (23/12). Mismo motor. */
  "e2e/subida-limite.spec.mjs",
  /* De quién son los datos (p2c, 03/12): la App lo pregunta en la primera bajada y sin saberlo no
     baja ni sube. Es el orden del arranque contra la nube, no una pantalla. */
  "e2e/datos-dueno-app.spec.mjs",
  /* La invitada que ya traía cartera no la sube encima de la del titular (p2d, 04/12): mezcla del pull. */
  "e2e/invitada-cartera-propia.spec.mjs",
  /* Y la puerta común (verif-p2d 2.ª, 04/12): lo local sin la marca de X se aparta antes de mezclar o subir. */
  "e2e/invitada-local-apartado.spec.mjs",
  /* Y el invariante (verif-p2d 3.ª, 04/12): solo sube a X un estado cuya base salió de la fila de X. */
  "e2e/invitada-base-de-x.spec.mjs",
  "e2e/cloud-historico-completo.spec.mjs",
  /* El banco espera a la nube (15/9): orden entre pull y sync, no una pantalla. */
  "e2e/banco-espera-nube.spec.mjs",
  "e2e/sync-resumen.spec.mjs",
  "e2e/swipe-pestanas.spec.mjs",
  // Ajustes y el perfil se abren desde cualquier pestaña; el trabajo de más lo mete App (11) o el CSS global (22/12/2026).
  "e2e/ajustes-sin-tiron.spec.mjs",
  /* Tableta a lo ancho (22/12/2026): las cuatro pestañas, Ajustes y las hojas en dos columnas, y el
     móvil sin tocar. Una fila nueva en cualquier pantalla puede romper el reparto. */
  "e2e/tableta-ancho.spec.mjs",
  /* Y en un ordenador: anchos grandes, ventanas bajas, Escape, rueda y tabulador (23/12/2026). */
  "e2e/pc-ancho.spec.mjs",
  /* Ramas de iPad (mc-ios, franjas, asiento WAAPI, cola sin rIC) apagadas en Chromium móvil (08/12/2026). */
  "e2e/fluidez-android-intacta.spec.mjs",
  /* Temas y temáticas (UX-07) son CSS global de `shell.html` y selección en Ajustes:
     cualquier pestaña puede romper su contraste, no una pantalla concreta. */
  "e2e/apariencia-temas.spec.mjs",
  /* Igual de transversal: el teclado de Apuntar cabe o no según el CSS global de las hojas, y el
     contraste de `--muted-2` y del menta de Claro sale de los tokens de `shell.html`. */
  "e2e/apuntar-teclado-visible.spec.mjs",
  /* Rediseño de Apuntar (auditoría 15/11): importe, alto de la hoja y letra Enorme dependen del
     CSS global de las hojas y del zoom del body, no solo de la pantalla de Gastos. */
  "e2e/apuntar-rediseno.spec.mjs",
  /* Remate 235 (16/11): el banco con logos en la fila del pago es de 02 y lo usan Apuntar (14) y la
     ficha (04); la ficha pierde la tarjeta de origen y sus filas pasan a chips. */
  "e2e/banco-logos-ficha.spec.mjs",
  // INC-2709-12: el + de Cyberpunk por encima de la corriente de la barra, en todas las pestañas.
  "e2e/cyber-fab.spec.mjs",
  "e2e/rebote-barra-inferior.spec.mjs",
  /* Hermano del de arriba, y hace falta que sean DOS. Aquél mueve el scroll con `scrollTop` por
     JS, que es el camino que nunca se rompió: se quedó verde mientras ella no se escondía con el
     dedo (11/9). Éste baja con `Input.dispatchTouchEvent` y es el que caza eso. */
  "e2e/botnav-esconder.spec.mjs",
  // INC-2709-13: el FAB no se recorta en recto al esconderse la barra (contorno en el primer frame oculto).
  "e2e/botnav-fab-recorte.spec.mjs",
  // INC-2709-13: la rayita de la pestaña activa se va con la barra escondida y la corriente Cyberpunk se queda.
  "e2e/botnav-indicador.spec.mjs",
  "e2e/rendimiento.spec.mjs",
  "e2e/rendimiento-tabs.spec.mjs",
  "e2e/rendimiento-sostenido.spec.mjs",
  /* 25/10: el ACK de la nube + cualquier re-render de App = envío y repintado de las cuatro
     pestañas en cada desliz. Lo provoca el sync de estado, no una pantalla. */
  "e2e/rendimiento-ack-nube.spec.mjs",
  "e2e/volver-cifras-de-ahora.spec.mjs",
  /* Va aquí y no colgando de `04-tab-gastos.js` a propósito: lo que vigila es una regla de CSS
     global (`button{user-select:none}`), y quien la puede romper sin querer es cualquiera que
     toque `src/shell.html` o meta una pantalla nueva, no solo quien toque Gastos. */
  "e2e/pulsacion-larga.spec.mjs",
  /* UX-01: geometría de `.page-scroll-host` en `shell.html` (layout-shift al cambiar tab). */
  "e2e/ux01-layout-shift.spec.mjs",
  /* 2026-10-10: una página que no es el host no puede tener cajas visibles en el viewport
     (el desglose de Gastos atravesaba `visibility:hidden` y, con temática, tapaba Inicio). */
  "e2e/inicio-solape-gastos.spec.mjs",
  /* A/B idiomas: en/ca fuera del bundle; arranque debe esperar el JSON. */
  "e2e/i18n-pack.spec.mjs",
  /* Regresión 4.19.100: hojas sin body tienen que scrollear; Apuntar mantiene CTA fijo. */
  "e2e/hojas-scroll.spec.mjs",
  /* SEC-01: toast del bank-callback sin texto crudo de la URL. SEG-02/16: la vuelta solo cuenta
     si este móvil salió a conectar, y el token se canjea antes de dar el banco por conectado. */
  "e2e/bank-callback-msg.spec.mjs",
  /* R-07: un commit de App no lee el scroll de las páginas (maquetación forzada por commit). */
  "e2e/commit-sin-leer-scroll.spec.mjs",
];

const STEPS_DOCS = ["guard-privacy", "docs-frescura", "memoria-espejo", "retencion"];
const STEPS_ANDROID = ["guard-privacy", "webdebug-guard", "icono-fuvy", "arranque-android", "widget-coherente", "widget-app-misma-fila", "widget-arbitraje", "widget-offline", "widget-unknown-loss", "widget-unknown-journal", "widget-notificacion-render", "widget-inicio-paridad", "widget-puente-ciclo", "ingest-identity", "ingest-handler", "tr-login-v2"];
const STEPS_SUPABASE = [
  "traspaso-propio-derivado", "dividendo-reinvertido", "nomina-reenviada", "traspaso-conjunta", "paga-extra-mes", "comision-cajero",
  "sec02-edge-limits-replay",
  "prod117-edge-compat",
  "help-assistant", "guard-privacy", "edge-sintaxis", "presupuesto-servidor", "cuotas-deudas", "meta-aportacion", "widget-coherente", "widget-app-misma-fila", "widget-arbitraje", "widget-offline", "widget-unknown-loss", "widget-unknown-journal", "widget-notificacion-render", "widget-inicio-paridad", "widget-puente-ciclo",
  "month-window", "fecha-icu72", "dia-madrid-sin-intl", "wallet-notis", "ingest-classify", "ingest-identity", "ingest-handler", "ingest-atajos-ios", "ingest-native-slots", "ingest-native-phase1", "divisa-original", "presupuesto-rendimiento",
  "grants-migraciones", "rls-cobertura", "aislamiento-dos-usuarios", "entrada-edge", "h2-account-phases", "h2-account-identity", "bank-sync-paging", "bank-freno", "bank-rate-contracts", "bank-callback-state", "bank-confirm", "bank-rate-client", "bank-download-incomplete", "bank-sync-progreso", "bank-sync-acuse", "bank-reconnect", "bank-reconnect-vivo", "bank-renovar", "bank-permiso-largo", "bank-revoke-callback-race", "tr-open-banking", "myinvestor-sync-outcomes", "myinvestor-keepalive",
  "categorize-limitador", "categorize-handler",
  // Plazos de retención: migración 0034 + docs/RETENCION.md + privacy (2/12/2026).
  "retencion",
  // Borrar cuenta se lleva toda tabla con user_id (cascada + Edge), fila 17 de salida (12/12).
  "cascada-borrado",
  // Cruza los códigos cerrados de las Edge de brókers con los textos de la app (19/11).
  "broker-api",
  // Aislamiento RLS estático de supabase/migrations (vender, 12/12).
  "rls-aislamiento",
];

/* Specs de WebKit a tamaño de iPhone (`e2e-ios/`, playwright.ios.config.mjs). Hoy NO los corre la CI:
   se lanzan a mano (docs/TESTING.md). Estar aquí no los hace correr; obliga a que quien añade uno lo
   apunte, igual que E2E_MAP con `e2e/`, y tests/relevant-tests.test.mjs falla si hay uno sin apuntar
   o una línea que ya no existe (03/12: un spec nuevo en e2e-ios/ no hacía saltar nada). */
export const E2E_IOS = [
  "e2e-ios/ios-nativa.spec.mjs",
  "e2e-ios/dos-moviles-webkit.spec.mjs",
  "e2e-ios/humo-iphone.spec.mjs",
  "e2e-ios/ipad-columna.spec.mjs",
  "e2e-ios/ipad-fluidez.spec.mjs",
  "e2e-ios/ipad-movimiento.spec.mjs",
  "e2e-ios/splash-ios.spec.mjs",
  "e2e-ios/velo-perfil.spec.mjs",
  "e2e-ios/sw-aviso-version.spec.mjs",
  "e2e-ios/compartir-datos.spec.mjs",
  "e2e-ios/dos-correos.spec.mjs",
  "e2e-ios/barra-safe-area.spec.mjs",
];

export function posixPath(p) {
  return String(p || "").replace(/\\/g, "/").replace(/^\.\//, "");
}

function isIgnored(f) {
  return f === "public/index.html" || f.startsWith("public/vendor/") ||
    f.startsWith("tools/") || f.startsWith(".cursor/");
}

function isMeta(f) {
  return f === "VERSION" || f === "package.json" || f === "package-lock.json" ||
    f === "public/apk.json" || f === ".gitignore" || f === ".gitattributes" || f === ".editorconfig";
}

function isDocs(f) {
  if (f.endsWith(".md")) return true;
  return f.startsWith("docs/") || f === "LICENSE";
}

function isAndroid(f) { return f.startsWith("android/"); }
function isSupabase(f) { return f.startsWith("supabase/"); }
function isSrc(f) {
  return f.startsWith("src/") || f === "src/shell.html";
}
function isE2e(f) { return f.startsWith("e2e/") && f.endsWith(".spec.mjs"); }
function isUnitTest(f) { return f.startsWith("tests/") && f.endsWith(".test.mjs"); }
function isWorkflow(f) { return f.startsWith(".github/"); }
function isCore(f) { return CORE.includes(f); }

function full(reason) {
  return {
    reason, build: true, deno: true, playwright: true,
    e2e: "all", steps: "all",
  };
}

/**
 * @param {string[]} files
 * @returns {{ reason: string, build: boolean, deno: boolean, playwright: boolean,
 *             e2e: "all"|"none"|string[], steps: "all"|string[] }}
 */
export function planFromFiles(files) {
  const raw = (files || []).map(posixPath).filter(Boolean);
  const list = raw.filter((f) => !isIgnored(f));
  if (!list.length) return full("sin lista de ficheros (no adivinar: suite entera)");

  if (list.some(isWorkflow) || list.some(isCore)) {
    const cual = list.find(isWorkflow) || list.find(isCore);
    return full("núcleo o CI: " + cual);
  }

  const rest = list.filter((f) => !isMeta(f));
  if (!rest.length) {
    return {
      reason: "solo VERSION/package (docs-frescura)",
      build: false, deno: false, playwright: false, e2e: "none", steps: STEPS_DOCS,
    };
  }

  const kinds = new Set();
  for (const f of rest) {
    if (isDocs(f)) kinds.add("docs");
    else if (isAndroid(f)) kinds.add("android");
    else if (isSupabase(f)) kinds.add("supabase");
    else if (isSrc(f)) kinds.add("src");
    else if (isE2e(f)) kinds.add("e2e");
    else if (isUnitTest(f)) kinds.add("unit");
    else if (TEST_REGISTRY.includes(f)) kinds.add("registry");
    else if (f.startsWith("scripts/")) kinds.add("scripts");
    else kinds.add("other");
  }

  if (kinds.has("other")) return full("fichero sin clasificar: " + rest.find((f) => {
    return !isDocs(f) && !isAndroid(f) && !isSupabase(f) && !isSrc(f) && !isE2e(f) &&
      !isUnitTest(f) && !f.startsWith("scripts/");
  }));

  const only = (...ks) => ks.every((k) => kinds.has(k)) && kinds.size === ks.length;
  const onlySubset = (...ks) => [...kinds].every((k) => ks.includes(k));

  if (only("docs") || (kinds.size === 1 && kinds.has("docs"))) {
    return {
      reason: "solo documentación",
      build: false, deno: false, playwright: false, e2e: "none", steps: STEPS_DOCS,
    };
  }
  if (only("android")) {
    return {
      reason: "solo nativo Android",
      build: false, deno: false, playwright: false, e2e: "none", steps: STEPS_ANDROID,
    };
  }
  if (only("supabase")) {
    return {
      reason: "solo supabase (ingest / migraciones)",
      build: false, deno: true, playwright: false, e2e: "none", steps: STEPS_SUPABASE,
    };
  }

  // scripts/ o tests/ unitarios, sin src: unitarios, sin e2e ni Chromium.
  if (onlySubset("scripts", "unit", "docs")) {
    return {
      reason: "tooling / tests unitarios",
      build: true, deno: false, playwright: false, e2e: "none", steps: "all",
    };
  }

  // src y/o e2e: unitarios (el monolito) + e2e del mapa. Deno solo si también supabase.
  const srcFiles = rest.filter(isSrc);
  const e2eFiles = rest.filter(isE2e);
  const specs = new Set(e2eFiles);
  let unmapped = [];
  for (const f of srcFiles) {
    // TODAS las entradas del módulo, no solo la primera: con `find` las repetidas (14-v4-screens
    // tiene varias) no corrían nunca en beta y plan-recibos-v6 quedaba sin ejecutar (2026-10-28).
    const hits = E2E_MAP.filter((m) => m.file === f);
    if (hits.length) hits.forEach((h) => h.specs.forEach((s) => specs.add(s)));
    else unmapped.push(f);
  }
  if (unmapped.length) return full("módulo sin mapa e2e: " + unmapped[0] + " (añádelo a E2E_MAP o a CORE)");

  // Un cambio de pantalla también puede romper persistencia / swipe / frames.
  if (srcFiles.length) CROSSCUTTING.forEach((s) => specs.add(s));
  if (kinds.has("registry")) TEST_REGISTRY_SPECS.forEach((s) => specs.add(s));

  const e2e = specs.size ? [...specs].sort() : "none";
  return {
    reason: srcFiles.length
      ? ("src/e2e acotado: " + (srcFiles[0] || e2eFiles[0]))
      : kinds.has("registry") ? "registro de tests: " + rest.find((f) => TEST_REGISTRY.includes(f))
      : "specs e2e tocados",
    build: true,
    deno: kinds.has("supabase"),
    playwright: e2e !== "none",
    e2e,
    steps: "all",
  };
}

/* REPARTO DE LA CI EN PARALELO (8/11/2026). En serie, la suite entera de beta eran ~3,5 h. Los
   jobs de beta.yml leen esto de GITHUB_OUTPUT: qué trozos hacen falta y en cuántas máquinas.
   E2E: un shard por cada ~12 ficheros de spec, hasta E2E_SHARDS, más un job
   aparte para los de rendimiento, que se miden con un worker y sin vecinos. Un plan acotado a tres
   specs no levanta ocho Chromium para nada. */
/* 8 → 7 (3/12/2026): Actions deja 20 jobs a la vez en la cuenta. Con beta + 3 unit + 8 beta-sources +
   8 e2e + rendimiento eran 21 y uno esperaba a que acabase otro (run 46990970310: el e2e 8/8 salió a
   los 7 min y fue el más tardío). Con 4 workers por máquina (argsWorkersE2E) 7 trozos bastan. */
/* 7 → 6 (12/12/2026): esa máquina la usa el segundo trozo de rendimiento (E2E_PERF_SHARDS), que era
   el suelo de la CI. Siguen siendo 19 a la vez, con uno de margen. */
export const E2E_SHARDS = 6;
// 4 → 8 (1/12/2026): con 4, el trozo más lento de un plan completo llegaba a 36 min (run 45759256790)
// y era el cuello de toda la CI de beta. Los unitarios van en UNIT_SHARDS trozos (scripts/unit-shards.mjs).
export const BETA_SOURCES_SHARDS = 8;
export { UNIT_SHARDS };
/* ¿Es la suite ENTERA? Lo imprime el job «plan» como «plan-completo=si»: el promote y el deploy de
   Pages (scripts/suite-verificada.mjs) solo se saltan su suite si el run verde de ese árbol lo dice. */
export function planCompleto(plan) {
  return !!plan && plan.build !== false && plan.deno !== false && plan.playwright !== false
    && !plan.rapida && plan.e2e === "all" && (plan.steps === "all" || !plan.steps);
}
export function ciJobs(plan, specsEnDisco) {
  if (plan.rapida) return trabajosRapidos(plan);
  const steps = plan.steps === "all" || !plan.steps ? "all" : plan.steps;
  const betaSources = steps === "all" || steps.includes("beta-sources");
  const unit = steps === "all" || steps.some((s) => s !== "beta-sources") || plan.deno !== false;
  let e2e = [];
  if (plan.playwright !== false && plan.e2e !== "none") {
    const count = plan.e2e === "all" || !plan.e2e ? specsEnDisco : plan.e2e.length;
    const n = Math.min(E2E_SHARDS, Math.max(1, Math.ceil(count / 12)));
    for (let i = 1; i <= n; i++) e2e.push({ part: "e2e", shard: i + "/" + n });
    // Un plan acotado trae como mucho un par de specs de rendimiento: una máquina basta.
    if (plan.e2e === "all" || !plan.e2e) for (let i = 1; i <= E2E_PERF_SHARDS; i++) e2e.push({ part: "e2e-perf", shard: i + "/" + E2E_PERF_SHARDS });
    else e2e.push({ part: "e2e-perf", shard: "" });
  }
  const bs = betaSources ? Array.from({ length: BETA_SOURCES_SHARDS }, (_, i) => (i + 1) + "/" + BETA_SOURCES_SHARDS) : [];
  const unitShards = unit ? Array.from({ length: UNIT_SHARDS }, (_, i) => (i + 1) + "/" + UNIT_SHARDS) : [];
  return { unit, unitShards, betaSources, bs, e2e };
}

export function filesFromGit(before, sha) {
  if (!before || /^0+$/.test(before)) return null;
  const args = sha ? ["diff", "--name-only", before, sha] : ["diff", "--name-only", before];
  const r = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (r.status !== 0) return null;
  return r.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}

/** Los runs verdes de beta.yml en la rama beta, el más nuevo primero (o solo los de un commit). */
async function runsVerdes({ repo, token, api = "https://api.github.com", headSha = "" }) {
  const url = api + "/repos/" + repo + "/actions/workflows/beta.yml/runs?branch=beta&status=success&per_page=50" + (headSha ? "&head_sha=" + headSha : "");
  // Tres intentos: un tropiezo de la API ya no tiene detrás la suite entera, deja el push sin publicar.
  const espera = Number(process.env.MC_CI_ESPERA_MS || 5000);
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, {
        headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw new Error("API de Actions HTTP " + r.status);
      return (await r.json()).workflow_runs;
    } catch (e) {
      if (i === 3) throw e;
      await new Promise((ok) => setTimeout(ok, espera * i));
    }
  }
}

/**
 * CON QUÉ SE COMPARA EL PUSH: el último run de beta.yml en verde que sea ancestro de `sha`. Antes era
 * `event.before` (el push anterior), y si ese push había salido rojo el siguiente se saltaba sus e2e,
 * salía verde y publicaba con el rojo tapado (13/12/2026, runs 49108004142 → 49109899805). Ante
 * cualquier duda (API, permisos, un commit que no está en el clon) no hay base: el push sale rojo y no
 * publica (22/12/2026; antes corría la suite entera, que ya solo va a mano).
 * @returns {Promise<{base: string|null, motivo: string}>}
 */
export async function baseVerde({ sha, before, repo, token, api = "https://api.github.com" }) {
  try {
    for (const run of await runsVerdes({ repo, token, api })) {
      if (run.conclusion !== "success" || run.head_branch !== "beta") continue;
      const g = spawnSync("git", ["merge-base", "--is-ancestor", run.head_sha, sha], { cwd: root, encoding: "utf8" });
      if (g.status === 1) continue; // beta se reescribió: ese verde no está en esta historia
      if (g.status !== 0) throw new Error("git no puede comparar con " + run.head_sha);
      return { base: run.head_sha, motivo: "último verde de beta, run " + run.id +
        (run.head_sha === before ? " (el push anterior)" : " (el push anterior, " + (before || "").slice(0, 9) + ", no tiene run verde)") };
    }
    return { base: null, motivo: "ningún run verde de beta es ancestro" };
  } catch (e) {
    return { base: null, motivo: String(e && e.message || e) };
  }
}

function parseArgv(argv) {
  const out = { files: [], git: false, ci: false, write: "relevant-plan.json" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--git") out.git = true;
    else if (a === "--ci") out.ci = true;
    else if (a === "--files") {
      while (argv[i + 1] && !argv[i + 1].startsWith("--")) out.files.push(argv[++i]);
    } else if (a === "--write") out.write = argv[++i];
    else if (!a.startsWith("--")) out.files.push(a);
  }
  return out;
}

function printPlan(plan) {
  const e2e = plan.e2e === "all" ? "TODOS" : plan.e2e === "none" ? "ninguno" : plan.e2e.join(", ");
  const steps = plan.steps === "all" ? "todos los unitarios" : plan.steps.join(", ");
  console.log("relevant-tests: " + plan.reason);
  console.log("  build=" + plan.build + "  deno=" + plan.deno + "  playwright=" + plan.playwright);
  console.log("  steps: " + steps);
  console.log("  e2e: " + e2e);
  console.log("plan-completo=" + (planCompleto(plan) ? "si" : "no"));
}

const self = fileURLToPath(import.meta.url);
const invoked = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (self.toLowerCase() === invoked.toLowerCase()) await main();
async function main() {
  const opt = parseArgv(process.argv.slice(2));
  let files = opt.files;
  let plan = null;
  if (opt.ci) {
    const event = process.env.GITHUB_EVENT_NAME || "";
    const before = process.env.GITHUB_EVENT_BEFORE || "";
    const sha = process.env.GITHUB_SHA || "";
    if (event !== "push") {
      files = null;
    } else {
      /* LA VÍA RÁPIDA (22/12/2026, orden de Juanjo: a beta en menos de 10 minutos). Las pruebas del push
         ya no salen de qué ficheros toca (01, 02 u 11 eran la suite entera), sino de la lista que escribe
         quien sube más el paquete fijo. Si algo no cuadra, rojo y sin publicar. */
      const gh = { repo: process.env.GITHUB_REPOSITORY, token: process.env.GH_TOKEN, api: process.env.GITHUB_API_URL };
      try {
        const b = await baseVerde({ sha, before, ...gh });
        if (!b.base) throw new Error("sin base verde (" + b.motivo.replace(/\s+/g, " ") + "): no se sabe qué falta por probar. Relanza este run o pasa la suite entera a mano (gh workflow run beta.yml --ref refs/heads/beta)");
        console.log("base: " + b.base.slice(0, 9) + " · " + b.motivo);
        const r = await planRapido({ raiz: root, base: b.base, sha, before,
          esVerde: async (c) => (await runsVerdes({ ...gh, headSha: c })).some((x) => x.head_sha === c && x.head_branch === "beta" && x.conclusion === "success") });
        r.avisos.forEach((a) => console.log("::warning::" + a));
        plan = r.plan;
      } catch (e) {
        console.log("::error::" + String(e.message || e).replace(/\s+/g, " "));
        process.exitCode = 1;
        return;
      }
    }
  } else if (opt.git && !files.length) {
    files = filesFromGit("HEAD~1");
  }
  if (!plan) plan = files ? planFromFiles(files) : full(opt.ci
    ? "workflow_dispatch / no es un push: suite entera"
    : "no hay diff (rama nueva o git falló): suite entera");
  printPlan(plan);
  const outPath = path.join(root, opt.write);
  fs.writeFileSync(outPath, JSON.stringify(plan, null, 2));
  const ghOut = process.env.GITHUB_OUTPUT;
  if (ghOut) {
    fs.appendFileSync(ghOut, "playwright=" + plan.playwright + "\n");
    fs.appendFileSync(ghOut, "deno=" + plan.deno + "\n");
    fs.appendFileSync(ghOut, "reason=" + plan.reason.replace(/\r|\n/g, " ") + "\n");
    // Lo lee el paso «Plan: suite entera» de beta.yml (scripts/suite-verificada.mjs mira su conclusión).
    fs.appendFileSync(ghOut, "completo=" + (planCompleto(plan) ? "si" : "no") + "\n");
    const specsEnDisco = fs.readdirSync(path.join(root, "e2e"), { recursive: true })
      .filter((p) => String(p).endsWith(".spec.mjs")).length;
    const jobs = ciJobs(plan, specsEnDisco);
    // El plan entero en una línea: cada job lo vuelve a escribir en su máquina en vez de recalcularlo.
    fs.appendFileSync(ghOut, "plan=" + JSON.stringify(plan) + "\n");
    fs.appendFileSync(ghOut, "unit=" + jobs.unit + "\n");
    fs.appendFileSync(ghOut, "unit_shards=" + JSON.stringify(jobs.unitShards) + "\n");
    fs.appendFileSync(ghOut, "beta_sources=" + JSON.stringify(jobs.bs) + "\n");
    fs.appendFileSync(ghOut, "e2e=" + JSON.stringify(jobs.e2e) + "\n");
    console.log("  CI: unit=" + jobs.unitShards.length + " trozos  beta-sources=" + jobs.bs.length + " trozos  e2e=" + jobs.e2e.length + " jobs");
  }
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) {
    fs.appendFileSync(summary, "### Tests relevantes\n\n" + plan.reason + "\n\n");
    fs.appendFileSync(summary, "- Playwright: **" + (plan.playwright ? "sí" : "no") + "**\n");
    fs.appendFileSync(summary, "- Deno: **" + (plan.deno ? "sí" : "no") + "**\n");
    fs.appendFileSync(summary, "- e2e: " + (plan.e2e === "all" ? "suite entera" :
      plan.e2e === "none" ? "ninguno" : plan.e2e.map((s) => "`" + s + "`").join(", ")) + "\n");
  }
}
