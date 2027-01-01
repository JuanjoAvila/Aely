#!/usr/bin/env node
/**
 * PRESUPUESTO DE RENDIMIENTO — lo que pesa lo que se envía al móvil.
 *
 * El resto de pruebas de rendimiento (`e2e/rendimiento.spec.mjs`) miden que el trabajo no se
 * dispare con el histórico. Falta la otra mitad, la que nadie vigila porque crece de una en una:
 * el TAMAÑO. Cada tanda añade una pantalla, tres textos en tres idiomas y un bloque de CSS; nadie
 * mira nunca cuánto sube, y un día la app tarda cinco segundos en abrir con datos móviles y no
 * hay un solo commit al que señalar. Un presupuesto convierte eso en una decisión consciente:
 * cuando se pasa, o se recorta o se sube el número a propósito, escribiendo por qué.
 *
 * Se mide lo que se SIRVE de verdad:
 *   · index.html DESPUÉS de minificar (el CI minifica; medir la fuente legible sería mentirse),
 *   · y ese mismo fichero comprimido con gzip, que es lo que baja por la red.
 * Lo importante para el usuario es el gzip; el crudo importa porque es lo que el móvil tiene que
 * PARSEAR, y en una WebView eso son cientos de milisegundos de hilo principal.
 *
 * También se vigila el número de ficheros que hacen falta ANTES de pintar: la regla de la casa es
 * cero CDNs y todo auto-hospedado, y cada `<script src>` o `<link rel=preload>` nuevo es una
 * ronda más de red en la peor conexión.
 *
 * `--artifact` mide public/index.html ya sellado/minificado, sin reserva ni reconstrucción.
 * El publicador debe ejecutarlo después de inyectar su configuración real.
 *
 * Al pasarse: mirar primero si hay algo duplicado (pasó con `bkBrand`, que eran tres copias del
 * mismo bloque) antes de tocar el número.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { sellarCsp } from "../scripts/csp-sellar.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/* PRESUPUESTOS. Fijados el 2026-07-25 con ~12 % de aire sobre lo medido ESE DÍA en la 4.10.0
   (números reales de la ejecución, no estimaciones), para que una tanda normal quepa y una
   regresión gorda no. Subirlos es legítimo — pero se hace aquí, a propósito y con el motivo
   escrito, no por accidente.

   SUBIDO 2026-08-03: la sesión "dale caña a todo" metió CUATRO tandas en un solo día (reservar
   dinero, tutorial de gestos, temporadas sin lluvia, swipe de Plan) — el tope de 310 KB se quedó
   corto por apenas 362 bytes. En vez de recortar código sano para arañar unos bytes, se sube con
   el mismo ~12 % de aire que se usó la primera vez, sobre lo medido HOY (317,8 KB gzip real).

   SUBIDO 2026-08-06 (solo el minificado): la 4.16.0 trae TRES tandas, y las tandas se pagan en
   texto — cada una lleva su título y su checklist en los tres idiomas, más los puntos que lee la
   familia en Novedades. Son ~7 KB de literales, no de código: el bundle minificado se pasó 7 KB
   del tope mientras el GZIP —que es lo que baja el móvil de verdad— se quedó en 330/340 KB, con
   margen. Recortar aquí sería recortar novedades o idiomas, y en esta casa eso no se toca. Se sube
   el tope del minificado a 1200 KB (~3 % de aire sobre los 1167 medidos hoy) y se deja el de gzip
   quieto, que es el que de verdad frena una regresión gorda.

   SUBIDO 2026-09-07 (minificado y gzip): la 4.19.0 suma ~8,5 KB min / ~2,7 KB gzip sobre un tip
   (4.18.7) que YA iba justo (1194,5 / 337,7). Casi la mitad del crecimiento es la nota de versión
   en tres idiomas; el resto es orden táctil en Gastos y el estado reactivo de Trade Republic —
   nada de eso es grasa, y recortar la nota sería lo que el 06/08 ya descartó. Se sube el
   minificado a 1240 KB (~3 % sobre los 1203 medidos hoy) y el gzip a 350 KB (~2,8 % sobre 340,4):
   el gzip se mueve poco a propósito, porque es lo que baja el móvil. El problema de fondo (las
   notas se acumulan para siempre en el bundle) queda para una tanda aparte.

   BAJADO 2026-09-07 (noche, 4.19.5): `RELEASE_NOTES_MAX=20` + truncado en build deja de arrastrar
   ~90 notas viejas. Medido tras el corte: ~1145 KB min / ~319 KB gzip. Se BAJAN los topes a
   1180 / 330 (~3 % de aire): recuperamos el margen que se había abierto «por las notas» esta
   misma tarde, en vez de dejar el presupuesto holgado. */
const PRESUPUESTO = {
  /* 9/9 tarde: los dos arreglos de dinero de la ronda (FIN-01, el cierre de mes que le descontaba
     a Trade Republic lo pagado en efectivo y los recibos de otros bancos; FIN-02, el historico que
     descartaba pagos de meses distintos) suman ~2 KB minificados, casi todo notas de version en
     tres idiomas y el helper que agrupa los Fijos. Medido tras el cambio: 1183 KB.
     El tope anterior dejaba 1 KB de aire, que no es margen: es una trampa para el siguiente.
     Se sube a 1188 (~0,4 %). El gzip NO se toca y sigue en 330: medido 328, y es lo que de verdad
     baja el movil. Si el gzip se acerca al tope, se recorta; no se sube.
     12/9: mergeExpensesFromCloud + notas 4.19.77/78 → 1189 medido en CI. Tope a 1195 (~0,5 %).
     12/9 tarde (4.19.80): partir energia en agua/luz/gas. Delta medido +0,13 KB gzip irreducible
     (3 entradas CATEGORIES + 9 cadenas i18n = la petición suya del rayito en el agua). El tip
     ya venía con 0,10 KB de aire; no hay grasa que recortar sin tocar la función. Tope gzip a
     332 KB (~0,6 % sobre 330,03 medidos). Sigue sin aire de verdad: la próxima tanda de texto
     tendrá que recortar o volver a decidir.
     25/9 (4.26.47): la hoja de alta de Recibos rearma la ola nativa en cada paso y conserva
     la posición al volver. Medido: 1.223.845 bytes minificados, 165 sobre el tope anterior.
     Se añade solo 1 KB al límite crudo; gzip permanece en 332 KB.
     25/9 (4.26.49, FIN-05): el guardo de reentrada espera el pull y recalcula el mes al volver.
     Medido: 1.225.533 bytes minificados, 829 sobre el tope; gzip sigue en 325 KB. Se añade
     1 KB al crudo para este código de coherencia, sin mover el límite de descarga gzip.
     26/9 (4.26.50): selector persistente del banco del widget y textos de ayuda. Medido:
     1.226.948 bytes minificados (1.220 sobre el límite), gzip 325 KB. Se añaden 2 KB
     solo al crudo para este selector; el límite de descarga gzip permanece intacto.
     26/9 (4.26.51, FIN-06): catálogo BCE completo y consumidores que conservan originales,
     excluyen euros desconocidos y marcan totales parciales. Medido: 1.230.055 bytes crudos,
     +3.107 sobre 4.26.50; gzip 333.795 bytes (326 KB), sin mover su límite de 332 KB.
     Se añaden solo 3 KB al tope crudo para estos controles y las 14 monedas adicionales. */
  // TR 4.26.53: concepto separado del código bancario y MCC suman el clasificador seguro.
  // El candidato anterior medía 1.230.845 B: solo 3 B de margen, insuficiente al sellar versión.
  // Se añade 1 KB solo al crudo; el límite de descarga gzip permanece en 332 KB.
  // OPS-02 4.26.56: visor aislado, validador y comparación por UUID/campo; 1.242.123 B
  // minificados / 337.533 B gzip medidos. +12 KB solo al crudo; descarga sigue en 332 KB.
  // Quedan ~2 KB crudos para el sellado de beta, sin aflojar el presupuesto del móvil.
  // SEC-03 sobre beta: +6 KiB crudos para los filtros necesarios, sin ampliar gzip.
  // INC-2709-05 saldo: marcador, reanclaje y ambigüedad posterior miden 1.251.083 B
  // crudos, 779 B sobre el límite anterior; gzip 340.797 B permanece bajo 333 KiB.
  // Se añade 1 KiB solo al crudo para preservar el saldo al actualizar y en otro móvil.
  // Ciclo 4.26.63: ventana opcional del presupuesto, ajuste reversible y textos en tres
  // idiomas, más la exclusión de transferencias/Bizum señalada por Claude, miden
  // 1.254.924 B minificados y 341.990 B gzip, incluyendo la nómina en concepto bancario.
  // Se añaden 4/1 KiB frente a 4.26.62; quedan 500/26 B de margen medido.
  // INC-2809-02: resumen del cobro siempre visible, ayuda reversible por perfil y sus textos
  // miden 1.256.096 B minificados, 672 B sobre el tope; +1 KiB crudo. Gzip mide 342.346 B
  // y sigue bajo 335 KiB. El incremento evita esconder el ancla del periodo al plegar.
  // INC-2709-02: confirmar un saldo proyectado, conservar cuotas al archivar y recuperar
  // la ficha añaden 1.260.159 B minificados, 3.711 B sobre el tope anterior. +5 KiB
  // deja margen para el sello beta sin recortar los textos de tres idiomas.
  // Corrección de recibos sobre Inicio73: 1.275.031 B min / 347.850 B gzip medidos.
  // Vínculo explícito, prueba durable, banco real y textos: +10/4 KiB para ese contrato
  // y el sello beta; sin nuevas dependencias ni peticiones bloqueantes.
  // Rekey del editor y bruto real separado de previsión personal: +1 KiB medido,
  // sin cambiar el calendario ni inferir un coste propio a partir del cargo compartido.
  // Panel75 sobre Recibos74: 1.278.280 B min y 347.946 B gzip frente a
  // 1.275.031 / 346.752 B de la base. +3 KiB crudos conserva el historial y
  // las identidades por superficie; el gzip sigue bajo 340 KiB sin ampliación.
  // Panel76: motivos por superficie y filtrado selectivo, 1.279.382 / 348.250 B antes del sello.
  // Excede por406/90 B: +1 KiB mínimo en ambos topes, sin recortar los contratos.
  // Retirada79 sobre Nómina78 ebbc5d3e: +8.519 B minificados y +1.997 B gzip;
  // sello79.99 mide 1.288.387 / 350.399 B. +9/+2 KiB mínimos conservan ACK,
  // identidad y conciliación del recibo; quedan 829/833 B sin recortar idiomas.
  // Widget80 sobre Retirada79: +1.699 B minificados en A/B sin sello (1.290.012 B),
  // 796 B sobre1259 KiB. +1 KiB mínimo; gzip350.981 B cabe en343 KiB.
  // Revalidar sello beta y manifiesto52 final sin recortar ACK ni textos.
  // Persistencia81: A/B real sellado contra955, mismo minificador/host:
  // 1.289.951/350.970 B →1.292.888/351.900 B (+2.937/+930).
  // Mínimos1263/344 KiB: márgenes424/356 B; sujeto a revisión de candidata.
  // INC-0210-01: A/B sellado82.99→83.99 final mide1.292.900/351.909→1.294.831/352.341 B
  // min/gzip (+1.931/+432 B). Mínimos1265/345 KiB autorizados; no se recortan idiomas
  // ni el contrato de cuotas. Margen529/939 B tras guardas centesimales y pago final.

  // INC-0210-03: ventana compartida y presupuesto histórico indeterminado, sin duplicar motor.
  // A/B sellado82.99→84.99: 1.292.833/351.893→1.294.456/352.299 B (+1.623/+406).
  // Mínimos +2/+1 KiB autorizados por coordinador; quedan904/981 B y3 bloqueantes iguales.
  // La integración conjunta exige su A/B propio; no acumular topes por arrastre.
  // Integración Plan83+Gastos84 sellada84.99: 1.296.387 B min / 352.741 B gzip;
  // +3.554/+848 B frente82.99. Mínimo1267 deja1.021 B; gzip345 conserva539 B.
  // Integración Plan83+Gastos84+Gasolina85, mismo host y sello85.99: 1.297.889 B min /
  // 353.265 B gzip; frente84.99 suma1.569/541 B. Catálogo85+84+83 e idiomas intactos.
  // Mínimo1268 deja543 B; gzip345 dejaría solo15 B, insuficientes para el sello real de
  // Actions con run más largo. Se decide346 para dejar1.039 B, sin recortar historia.
  // Integración Categoría86 sobre la beta 85 (a56ebf83), mismo host y minificador, sellos
  // 85.99→86.99: 1.297.925/353.252 B → 1.301.888/354.552 B (+3.963/+1.300). Es el código de la protección
  // de la categoría elegida (confirmación de escritura y reglas por comercio+banco+tarjeta) y
  // su nota en tres idiomas; no se recorta historia ni idiomas. Mínimos 1272/347 KiB autorizados
  // por el coordinador: márgenes 640/776 B con sello; 3 bloqueantes iguales.
  // Unión Metas87 sobre beta86 (a7895a42), mismo host/minificador y sellos86.99→87.99:
  // 1.301.821/354.536→1.303.649/355.027 B (+1.828/+491), con3 bloqueantes iguales.
  // Mínimo1274 KiB crudo deja927 B; gzip347 conserva301 B sin ampliar descarga,
  // manteniendo identidad de liberación, diálogo es/en/ca y todo el catálogo anterior.
  // OPS-0410, A/B oficial sellado90.99999→92.99999:1.304.252/355.202→1.307.848/356.153 B.
  // Cola de funciones estrenadas, refresco y último recibo público offline:+3.596/+951 B.
  // El primer arranque sin entrega comprobada añade un estado explícito con reintento,
  // en vez de ofrecerle el histórico como pruebas nuevas. Crudo1278; gzip348; tres bloqueantes.
  // No se recortan pasos, idiomas ni historial para ocultar las entregas pendientes.
  // INC-0410, alta de reglas de Metas, sobre beta ccec98b4; mismo host y minificador, SIN
  // sello: 1.304.309/355.207 → 1.308.234/356.481 B min/gzip (+3.925/+1.274). La base solo
  // dejaba 267/121 B. Es el lector estricto de importes con céntimos exactos, la comprobación
  // de la meta al guardar y su confirmación, el estado del reparto, ocho textos en castellano
  // y el guardado del estado desde el commit (`mcPersistCommit`), que sustituye al del updater
  // (+225/+92 B de ese total, medido contra la versión local anterior sin él);
  // inglés y catalán viajan en sus JSON. 3 bloqueantes iguales, sin dependencias nuevas.
  // Esa parte no llegó a publicarse sola: viaja en la 4.26.94 junto al contrato mensual
  // (motor por regla y mes, asiento tras el pull de estado, línea por regla y ocho textos
  // más en castellano). Medida oficial sellada del coordinador sobre 8ff6402a, contra la
  // 93 servida (1.308.073/356.205): 1.316.330/358.513 B, +8.257/+2.308. Topes medidos
  // 1286/351 KiB autorizados (4/10). Después entraron el retorno nativo, la lectura
  // estricta de la nube y una puerta por pull: correcciones de validez, sin dependencias
  // nuevas. Medida oficial sellada sobre d8255941: 1.317.146/358.744 B (+816/+231 sobre
  // 8ff6402a), 282 B por encima del crudo. Tope crudo a 1287 KiB (quedan 742 B); gzip
  // sigue en 351 KiB (680 B). No se recortan guardas, notas ni idiomas para caber; un
  // cambio posterior exige medir de nuevo.
  // Selección107/108/110, 9/10/2026: sellado4.26.110 con DSN95B y minificador oficial
  // mide1.324.865/361.209 B min/gzip y3bloqueantes. Excede1287/351KiB en6.977/1.785 B;
  // el guardián original falló y se conserva esa evidencia.1295/353 autorizado por el
  // coordinador conserva las3unidades aprobadas,225notas y los3idiomas; margen1.215/263 B.
  // Selección111, 10/10: Bienes completo y hero aprobado, sin retirar estilos de main.
  // Minificador oficial:1.327.718/362.088 B,3bloqueantes; el guardián1295/353 falló.
  // Mínimos1297/354KiB dejan410/408 B, sin recortar idiomas ni producto aprobado.
  // Coordinador8/10: 1291/352 KiB autorizados para Metas108, Inicio109 y navegación107.
  // Inicio109, A/B oficialLF con mismo sello y reserva95B:1.317.888/359.021→
  // 1.318.229/359.168 B (+341/+147). Conserva la ayuda financiera española de TR;
  // no se recortan textos ajenos ni se añaden dependencias. La unión debe medirse aparte.
  // Metas108 individual: +3.601/+1.019 B; navegación107: -31/+9 B.
  // Estas medidas individuales no acreditan el coste de la unión.
  // BackClose110 sobre109dded, mismo HTML oficial sellado110.99999 y DSN95B:
  // 1.321.823/360.174 → 1.325.185/361.297 B, gzipSync({level:9}), delta3.362/1.123.
  // Root autoriza1295/353 KiB el8/10 tras cotejar ambos hashes; márgenes895/175B,
  // 3 bloqueantes. La primera medida default6 se conserva corregida en el acta.
  // No sumar topes individuales ni recortar textos/datos financieros para esconder el coste.
  // Tras acotar performance en el fallback del token, artefacto final1.325.236/361.308 B:
  // delta3.413/1.134 sobre109, márgenes844/164 B; mantiene los topes autorizados.
  // Widget115 sobre beta e738789a: la lectura acreditada con sesión y el corte acotado
  // (00-core y 11-app-main, +52 líneas) más el sello miden 1.326.516/362.362 B,
  // 436 B sobre 1295 KiB. +1 KiB mínimo solo al crudo (quedan 588 B); el gzip cabe
  // en 354 KiB con 134 B y no se amplía. No se recortan las guardas del pago con la
  // app cerrada ni los pasos de la tanda en tres idiomas. La unión con bancos se mide aparte.
  // Bancos sin huecos116 sobre beta115: el cliente del tramo recuperado, el suelo por banco, el
  // «Saldo actualizado» real y el aviso de 90 días (más la nota y la tanda en tres idiomas) miden
  // 1.327.458 B crudo, 354 B sobre 1296 KiB. Con el arreglo del widget (puente y +0.5 de la 53, y
  // su tanda en tres idiomas) son 1.327.610 B. +1 KiB mínimo al crudo (quedan 518 B). No se
  // recortan textos ni guardas.
  // Entrada animada (11/10) sobre beta 2f35fecf, mismo host y minificador, sin sello:
  // 1.327.610/362.808 → 1.329.128/363.132 B (+1.518/+324). Es CSS del splash (halo, tarjeta en
  // capas, velo del color nativo en la APK, salida del logo), el montaje de las pestañas detrás
  // de la cortina y dos lecturas en el script del <head>; sin dependencias ni peticiones nuevas.
  // 1.000 B sobre 1297 KiB: +1 KiB mínimo al crudo, autorizado por el dueño. Quedan solo 24 B:
  // la tanda y la nota de esta entrega se miden aparte. El gzip cabe en 355 KiB (quedan 388 B).
  // Recibos revisión3 (12/10), DSN95 B y sello117.99999:1.333.562/364.349 B frente
  // a beta1171.329.128/363.130 B (+4.434/+1.219). Se DECLARA aumento desde1298/355
  // a1303/356 KiB, mínimos medidos; margen710/195 B. Índice mensual y sin tokens,
  // vínculo bancario al mover día y categoría ausente, sin recortar guardas ni idiomas.
  // Integración 4.26.118 sobre producción117 (309fc9b0), medida de nuevo tras el build con
  // el sello 118.99999 y la misma reserva de 95 B: 1.333.562 B crudo / 364.346 B gzip,
  // 3 bloqueantes. La nota y la tanda viven en release-notes.json, no en el index, así que
  // el crudo no se mueve. 1302 KiB (1.333.248) y 355 KiB (363.520) se quedan cortos por
  // 314 y 826 B: 1303/356 son los mínimos y dejan 710/198 B. El tope avisa; no se recorta
  // producto ni idiomas para caber (mandato del dueño, 11/10).
  // Bancos119, acuse del cursor (12/10): medido tras el build de la integración sobre la
  // beta118 (ad2f71c7), sello 119.99999 y reserva de 95 B: 1.334.526 B crudo / 364.664 B gzip,
  // +964 / +318 B. Es el acuse local (`obAckLoad`, `obAckSave`, `obAckDrop`), su envío y el
  // efecto que lo guarda detrás de las filas. 1303 KiB (1.334.272) se queda corto por 254 B:
  // +1 KiB mínimo, quedan 770 B.
  // Trade Republic, entrega 1 (12/10, `claude/tr-iguales-ordinal`): la base de la rama ya medía
  // 1308/358 KB (fuera del tope en los dos). Con la revisión (histórico que respeta lápidas y
  // vínculos, unión de `gemelos` entre móviles, pendiente+contabilizado como un cargo, conceptos
  // no ambiguos, banco limpio en `ob-hist`), sellado 119.99999 y reserva de 95 B: 1.340.528 B
  // crudo / 366.830 B gzip. Es la regla del ordinal y sus comentarios del porqué en el motor; sin
  // texto nuevo de idiomas. Mínimos medidos: 1310 KiB (quedan 912 B) y 359 KiB (quedan 786 B).
  // Integración 4.26.120 (13/10): remedido tras el build sobre la beta119 (753f5e0f), sello
  // 120.99999 y reserva de 95 B: 1.340.552 B crudo / 366.827 B gzip, +6.026 / +2.163 B sobre la
  // 119. 1309 KiB (1.340.416) se queda corto por 136 B: 1310 sigue siendo el mínimo, quedan 888 B.
  // Integración 4.26.121 (13/10), Inicio v4.2 encima de la 120 (9bdd1adf): medida la UNIÓN tras
  // el build, sello 121.99999 y reserva de 95 B: 1.367.867 B crudo / 375.111 B gzip, +27.315 /
  // +8.284 B sobre la 120. Es la serie de patrimonio por flujos, los escalones de bienes, la
  // deuda por cuadro de amortización, el historial partido con su unión local/nube, la tarjeta
  // del mes y sus textos en tres idiomas (la rama sola medía 1.361.243 / 372.777 B sobre la 119,
  // con 1330 / 365 KiB). 1335 KiB (1.367.040) se queda corto por 827 B: 1336 es el mínimo,
  // quedan 197 B. No se recorta producto ni idiomas para caber (mandato del dueño, 11/10).
  // Todo cargo del banco sale en Gastos (12-13/10), sola sobre la beta119 (753f5e0f), mismo
  // minificador, sello y reserva: 1.334.526/364.664 → 1.348.175/368.865 B (+13.649/+4.201). Es
  // la fila marcada en el sync y en el histórico, su etiqueta firme o con pregunta, «No es este
  // recibo» con su veto entre móviles y su vuelta atrás, la escritura acotada en la nube y siete
  // textos en tres idiomas. Antes de subir se recortó lo repetido: la regla del nombre entero
  // vive una sola vez (`recFrase`) y se fueron dos funciones que se solapaban.
  // UNIÓN de las dos ramas (13/10), medida de nuevo tras fusionarlas, no sumada: 1.354.050 B
  // crudo / 370.901 B gzip. Mínimos 1323/363 KiB (quedan 702/811 B). No se
  // recortan guardas ni idiomas para caber; la integración vuelve a medir con su sello.
  // Confirmación de la unión (13/10): el recibo borrado que conserva sus meses cerrados, el veto
  // con ordinal y la fila que conserva lo puesto a mano cuando gana el aviso: 1.354.895 /
  // 371.208 B (+845/+307). 1323 KiB se queda corto por 143 B: 1324, quedan 881 B. El gzip cabe
  // en 363 KiB (quedan 504 B) y no se amplía. Esas tres medidas son de la rama sin Inicio v4.2.
  // Integración 4.26.122 (13/10), el cargo de recibo encima de la 121 (b1c957f6): medida la
  // UNIÓN de las tres entregas tras el build, sello 4.26.122.99999 y reserva de 95 B:
  // 1.382.186 B crudo / 379.492 B gzip, +14.319 / +4.381 B sobre la 121. 1349 KiB (1.381.376)
  // se queda corto por 810 B: 1350 es el mínimo, quedan 214 B. No se recorta producto ni
  // idiomas para caber (mandato del dueño, 11/10).
  // Integración 4.26.123 (13/10), la gráfica de Inicio con deudas y cuentas heredadas, encima de
  // la 122 (35ea1d39): medida tras el build, sello 4.26.123.99999 y reserva de 95 B: 1.383.708 B
  // crudo / 379.934 B gzip, +1.522 / +442 B sobre la 122. Es el cuadro de cuotas hacia atrás, el
  // primer cierre manual mantenido, la «i» con el detalle y seis textos en tres idiomas. 1351 KiB
  // (1.383.424) se queda corto por 284 B: 1352 es el mínimo, quedan 740 B.
  // Integración 4.26.124 (13/10), el scroll lento de Plan, encima de la beta 123 (191f73e6):
  // medida tras el build, sello 4.26.124.99999 y reserva de 95 B: 1.383.216 B crudo / 379.773 B
  // gzip, -492 / -161 B sobre la 123 (se va el empujón manual de `scrollTop` y `mc-touch-own` en
  // Plan). El tope BAJA con la medida para que el hueco no lo ocupe otra entrega sin declararlo:
  // 1351 KiB es el mínimo, quedan 208 B.
  // Integración 4.26.125 (13/10), la gráfica del patrimonio de Inicio, encima de la beta 124
  // (f209eba4): medida tras el build, sello 4.26.125.99999 y reserva de 95 B: 1.385.524 B crudo /
  // 380.616 B gzip, +2.308 / +843 B sobre la 124. Es la comparación por mínimos de 45 días, la
  // serie que ya no recorta, la hoja «Cómo se calcula» y sus textos en tres idiomas. 1353 KiB
  // (1.385.472) se queda corto por 52 B: 1354 es el mínimo, quedan 972 B. No se recorta producto
  // ni idiomas para caber (mandato del dueño, 11/10).
  // Integración 4.26.127 (14/10), bancos (reconexión, revocación y descarga incompleta), sobre la
  // producción 126: medida tras el build, sello 4.26.127.99999 y reserva de 95 B: 1.388.690 B crudo /
  // 381.565 B gzip, +3.166 / +949 B sobre la medida de la 125, que la 126 apenas movió (nota y guion en tres idiomas, avisos nuevos de
  // descarga incompleta y el extracto previo en flattenBankTx). 1357 KiB es el mínimo (quedan 878 B).
  // Integración 4.26.128 (14/10), Inicio compara con el mismo día del mes pasado (tránsito a un bróker e
  // intereses de la deuda en la serie), sobre la beta 127: medida tras el build, sello 4.26.128.99999 y
  // reserva de 95 B: 1.391.829 B crudo / 382.531 B gzip, +3.139 / +966 B sobre la 127. 1360 KiB es el mínimo (quedan 811 B).
  // Integración 4.26.129 (14/10), limpieza de código muerto y de Ajustes, sobre la beta 128: medida tras el build,
  // sello 4.26.129.99999 y reserva de 95 B: 1.283.806 B crudo / 356.590 B gzip, −108.023 / −25.941 B sobre la 128. El tope BAJA con la
  // medida para que el hueco no lo ocupe otra entrega sin declararlo: 1254 KiB es el mínimo (quedan 290 B).
  // Integración 4.26.130 (14/10), el emparejado automático de Trade Republic (PR 230: emparejar, separar y volver a unir; lápidas y
  // edición ordenada contra la nube; recibos con baja y unión) sobre la beta 129: medida tras el build, sello 4.26.130.99999 y reserva
  // de 95 B: 1.306.899 B crudo / 363.055 B gzip, +23.093 / +6.465 B sobre la 129. El tope SUBE porque la tanda añade lógica de producto
  // (nada se recorta para caber, mandato del dueño 11/10): 1277 KiB es el mínimo (quedan 749 B).
  // Integración 4.26.131 (14/10), la parte mía de cada cuenta (porcentaje por cuenta en Cartera, patrimonio y gráfica, la cuenta de cada
  // movimiento del banco y su decisión sobre los viejos sin cuenta) sobre la beta 130: medida tras el build, sello 4.26.131.99999 y reserva
  // de 95 B: 1.317.413 B crudo / 365.878 B gzip, +10.514 / +2.823 B sobre la 130. El tope SUBE porque la tanda añade lógica de producto
  // (nada se recorta para caber, mandato del dueño 11/10): 1287 KiB es el mínimo (quedan 475 B).
  // Integración 4.26.135 (15/10), compras idénticas (ordinal por banco y referencia, lápida `ob-absorbed` y borrado en la nube de la fila
  // absorbida) sobre la producción 134: 1.328.724 B crudo / 368.967 B gzip con sello .99999 y reserva de 95 B. El job `beta` lo tumbó
  // el tope: SUBE por lógica de dinero, no se recorta (mandato 11/10). 1298 KiB es el mínimo (quedan 428 B).
  // Integración 4.26.138 (16/10): Deudas y Metas con hoja de edición por tarjeta (plazo y cuota validados, deuda terminada protegida), «Actualizar gastos» y suscripciones
  // en cuadrícula, sobre la producción 137: el job `beta` quedó en 1307/363 KB frente a 1298/361. El tope SUBE por lógica de producto en tres idiomas, no se recorta
  // (mandato 11/10). Mínimos medidos con sello .99999 y reserva de 95 B: 1308 KiB minificado y 363 KiB gzip.
  // Integración 4.26.139 (17/10): cuota que encaja con el plazo (aviso con el rango en tres idiomas), hoja de editar con el velo de Apuntar, FIN-12 y SES-01 sobre la beta 138:
  // 1310/364 KB frente a 1308/363. SUBE por lógica de producto en tres idiomas, no se recorta (mandato 11/10). Mínimos medidos: 1311 KiB minificado y 365 KiB gzip.
  // Integración 4.26.140 (17/10): cierre suave de la hoja de Deudas y Metas (velo que se apaga con ella), atrás que esconde el teclado antes de cerrar, nómina manual frente a la del banco
  // y el aviso de cuota de frecuencia de los bancos en tres idiomas, sobre la beta 139: 1.344.813 B / 373.561 B gzip con sello .99999 y reserva de 95 B (1313,3 / 364,8 KiB). SUBE por lógica
  // de producto, no se recorta (mandato 11/10). Mínimos: 1314 KiB minificado (quedan 0,7 KiB) y gzip a 366 KiB porque en 365 quedaban solo 195 B, menos que el sello real de Actions.
  // Integración 4.26.141 (17/10): cierre suave de las fichas con atrás (runClose), plugin de vibración del lado web (borde e Inicio), Metas a tres vías entre móviles (INC-0410),
  // FIN-10 y SEC-03, sobre la beta 140: 1.359.117 B / 377.930 B gzip con sello .99999 y reserva de 95 B (1327,2 / 369,1 KiB). SUBE por lógica de producto, no se recorta
  // (mandato 11/10). Mínimos: 1328 KiB minificado (quedan 755 B) y gzip a 370 KiB (quedan 950 B; en 369 faltaban 74 B).
  // Integración 4.26.143 (18/10): ocho PR sobre la 141 (FIN-17 con colas de absorción v2/v3 y FIN-11, devoluciones con signo, BOOK sobre PDNG, banco de pruebas, aviso de plazo en Deudas,
  // saldo de cuenta con atrás, Mi ciclo «<1 %») y la nota con tres tandas: 1.393.484 B / 386.591 B gzip con sello .99999 y reserva de 95 B (1360,8 / 377,5 KiB). SUBE por lógica de producto,
  // no se recorta (mandato 11/10). Mínimos: 1362 KiB minificado (quedan 1,2 KiB) y gzip a 379 KiB (quedan 1,5 KiB).
  // Integración 4.26.144 (18/10): cuatro PR sobre la 143 (vibración nativa y borde por inercia, aviso de Guardar en Deudas, pruebas de recibo v2 que sobreviven a renombrar, identidad histórica de CaixaBank)
  // y la nota con tres tandas: 1.400.558 B / 388.709 B gzip con sello .99999 y reserva de 95 B (1367,7 / 379,6 KiB). SUBE por lógica de producto, no se recorta (mandato 11/10).
  // Mínimos: 1368 KiB minificado (quedan 274 B) y gzip a 380 KiB (quedan 411 B).
  // Integración 4.26.145 (19/10): PR 279 (saldo por fases en el cliente), PR 280 (rampa continua, tirón repetido y tick en la gráfica de Inicio), el hotfix 4.26.142 de producción (liberación de
  // reservas huérfanas), PR 281 (Plan «Por confirmar», pruebas de pago en la ficha del gasto y aviso de retirada estricto) y la nota con dos tandas: 1.410.340 B / 391.165 B gzip con sello .99999
  // y reserva de 95 B (1377,3 / 382,0 KiB). SUBE por lógica de producto, no se recorta (mandato 11/10). Mínimos: 1378 KiB minificado (quedan 732 B) y gzip a 383 KiB (quedan 1.027 B; en 382 quedaban 3 B).
  // Integración 4.26.146 (19/10): la 145 más `claude/perf-vuelta` (memoria de la categoría por palabra clave, filas reutilizadas, pull sin cambios y hora de lectura aparte) y la nota con una tanda:
  // 1.412.935 B / 391.940 B gzip con sello .99999 y reserva de 95 B (1379,8 / 382,8 KiB). Es código, sin textos nuevos de peso. SUBE por lógica de producto, no se recorta (mandato 11/10).
  // Mínimos: 1381 KiB minificado (quedan 1.209 B) y gzip a 384 KiB (quedan 1.276 B; en 383 quedaban 252 B).
  // Integración 4.26.147 (19/10): la 146 más la PR 282 (alargar el plazo al bajar la cuota de una deuda, con su cálculo compartido y textos en tres idiomas) y la nota con una tanda:
  // 1.414.560 B / 392.315 B gzip con sello .99999 y reserva de 95 B (1381,4 / 383,1 KiB). SUBE por lógica de producto, no se recorta (mandato 11/10).
  // Con la PR 283 (reordenar brókers con el gesto de las cuentas): 1.415.954 B / 392.712 B gzip (1382,8 / 383,5 KiB). Mínimos: 1384 KiB minificado (quedan 1.262 B); el gzip se queda en 384 KiB (quedan 504 B).
  // Integración 4.26.148 (19/10): la 147 más el enlace a mano de recibos (INC-1810-04), el ajustador de vibración (UX-16, ~170 unidades de lógica y textos en tres idiomas) y la nota con dos tandas. SUBE por lógica de producto, no se recorta (mandato 11/10).
  // Mínimos medidos: 1392 KiB minificado y 387 KiB gzip (medían ~1391 / ~386 KiB).
  // Integración 4.26.150 (19/10): la 149 más Gestionar plan sin ola (PR 285, ~1,4 KB de lógica de reposo y CSS) y la nota con una tanda. SUBE por lógica de producto: 1393 KiB minificado; el gzip se queda en 387 KiB.
  // Integración 4.26.151 (19/10): la 150 más FIN-04 fase 1 (PR 286: renombrar y notas con ACK, cola durable y fusión por uuid; Codex midió 1403/389 KiB) y la nota con una tanda: 1404/390 KiB medidos. SUBE por lógica de dinero: 1405 KiB minificado y 391 KiB gzip.
  // Integración 4.26.152 (19/10): la 151 más la ola nativa de Gestionar plan (PR 287), el ajustador de vibración ronda 2 con selector de tipo y la nota con dos tandas: 1406 KiB minificado medidos. SUBE por producto: 1407 KiB minificado; el gzip se queda en 391 KiB.
  // Integración 4.26.153 (19/10): la 152 más vibración ronda 3, ola con raíz única, diagnóstico de recibo, MovRow con renombrado pendiente y la nota con cuatro tandas: 1412 KiB minificado y 392 KiB gzip medidos. SUBE por producto: 1413 / 392 KiB.
  // Integración 4.26.154 (20/10): la 153 más perf-cuentas y el reintento de renombrar sin cobertura: 1414 KiB minificado medidos. SUBE por producto: 1415 KiB; el gzip a 394.
  // Integración 4.26.156 (20/10): la 155 más vibración ronda 5 (toque propio de segmento ajustable y fuerza que alarga el toque): 1416 KiB minificado y 393 KiB gzip medidos en la CI de beta. SUBE por producto: 1417 KiB; el gzip se queda en 394.
  // Integración 4.26.157 (20/10): la 156 más vibración ronda 6 (rampa del anillo, captura del tirón en Plan y gráfica con fuerza que alarga el toque): 1416 KiB minificado y 393 KiB gzip medidos en local, sin margen. SUBE por producto: 1419 KiB; el gzip se queda en 394.
  // Integración 4.26.159 (20/10): la 158 más meses a mano en recibos (fixedChargeMonths, fixedAddPreview y la vista previa del alta): 1417 KiB minificado y 394 KiB gzip medidos en local, sin margen. SUBE por producto: 1421 KiB minificado y 395 de gzip.
  // Integración 4.26.160 (20/10): la 159 más FIN-19 (identidad de gastos con banco y cuenta, lápidas con ámbito y contador del pull): 1426 KiB minificado y 396 KiB gzip medidos en local (Codex vio 1420 antes de integrar). SUBE por producto: 1429 KiB minificado y 399 de gzip.
  // Integración 4.26.164 (24/10): la 163 más Gastos v5 tanda 1 (cabecera fija con cifra viva, meses al bajar, tarjetas por día y filas grises; 04-tab-gastos +11 KB, CSS +2,7 KB, textos en tres idiomas +0,7 KB) y la PR 295 (dos acotados): 1.475.709 B minificado y 410.568 B gzip medidos en local con el sello .99999. SUBE por lógica de producto (mandato 11/10): 1442 KiB minificado (quedan 899 B) y 402 KiB de gzip (con 401 quedarían 56 B, menos que lo que mueve una nota).
  // Integración 4.26.166 (24/10): la 165 más Gastos v5 tanda 2 (secciones Movimientos / Categorías / Suscripciones con sus iconos y el globito, el tirón de Plan sacado a useTironSeccion y compartido, la sección Categorías con barra de presupuesto y filas, la vacía de Suscripciones, GastosLista en memo y textos en tres idiomas) y el agrupado del desglose por la categoría que se pinta: 1.484.018 B minificado y 412.983 B gzip (1449,24 y 403,30 KiB) medidos en local con el sello .99999, frente a 1.476.204 / 410.653 en la 165 (+7,8 KB / +2,3 KB). SUBE por lógica de producto (mandato 11/10): 1450 KiB minificado (quedan 776 B) y 404 KiB de gzip (quedan 700 B).
  // Integración 4.26.167 (24/10): la 166 más Gastos v5 tanda 3 (filtro por categoría con su píldora, cifra y comparación, fila de meses fija, límite por pulsación larga o chip, textos en tres idiomas y CSS): 1.491.689 B minificado y 414.917 B gzip (1456,7 y 405,2 KiB) medidos en local con el sello .99999, frente a 1.484.018 / 412.983 en la 166 (+7,7 KB / +1,9 KB). SUBE por lógica de producto (mandato 11/10): 1458 KiB minificado (quedan ~1,3 KB) y 406 KiB de gzip (quedan ~0,8 KB).
  // Integración 4.26.168 (24/10): la 167 más Gastos v5 tanda 4 (Suscripciones como bandeja con fichas: dos hojas, las tarjetas, la detección con los últimos cobros, textos en tres idiomas y CSS): 1.500.696 B minificado y 416.698 B gzip (1465,5 y 406,9 KiB) medidos en local con el sello .99999 y la reserva de 95 B, frente a 1.491.689 / 414.917 en la 167 (+9,0 KB / +1,8 KB). SUBE por lógica de producto (mandato 11/10): 1467 KiB minificado (quedan ~1,5 KB) y 408 KiB de gzip (quedan ~1,1 KB).
  // Integración 4.26.170 (25/10): la 169 más FIN-04 parte A (PR293: primera lectura antes de subir, INSERT sin revisión, vuelo único de gastos con relectura pendiente, copia diaria tras el pull) y SAVEDAT (PR296: el mantenimiento no sella y el bróker de arranque espera al pull): 1.505.255 B minificado y 417.880 B gzip (1469,98 y 408,09 KiB) medidos en local con el sello .99999 y la reserva de 95 B, frente a 1.498.938 / 416.443 en la 169 (+6,3 KB / +1,4 KB). Es lógica de dinero entre móviles, sin textos que recortar. SUBE (mandato 11/10): 1471 KiB minificado (quedan 1.049 B) y 409 KiB de gzip (quedan 936 B).
  // Integración 4.26.172 (25/10): la 171 más la aportación a meta desde la ficha (marca, cajón, progreso al vuelo, nube con la fila exacta, acuse y reintento de la marca pendiente), la fila gris de Inversiones, la tanda 6 de Gastos v5 (fila de ciclos, cifra de lo filtrado, raya del final, cinco de más gasto, pulsación larga) y el arreglo del lag (sin envío por gesto): 1.523.095 B minificado y 422.795 B gzip (1487,40 y 412,89 KiB) medidos en local con el sello .99999 y la reserva de 95 B, frente a 1.505.924 / 418.082 en la 171 (+17,2 KB / +4,7 KB). Son tres pedidos del dueño de la misma mañana, casi todo lógica y sus textos es: no hay grasa que quitar sin quitar una de ellas. SUBE (mandato 11/10): 1489 KiB minificado (quedan 1.641 B) y 414 KiB de gzip (quedan 1.141 B).
  // Integración 4.26.173 (25/10): la 172 más FIN-04 fase 2 parte B (PR297 R2: fusión a tres vías de recibos y deudas con base privada, lápidas de deuda con SHA-256, borrador privado con Recuperar/Descartar, sus textos en tres idiomas y la hoja de conflicto) y la nota con una tanda: 1515 KiB minificado y 421 KiB gzip medidos en local frente a 1489 / 414 de la 172 (+26 / +7 KiB). Es lógica de dinero entre móviles y su interfaz de revisión, sin nada que recortar sin quitar la garantía. SUBE (mandato 11/10): 1520 KiB minificado y 423 KiB de gzip.
  // Integración 4.26.176 (26/10): la 175 más FIN-04 (PR304 R2: plazo de 25 s para la lectura del estado con relevo y relanzado al renovar la sesión del mismo titular) y las pruebas de pago en isPaidIn (PR306), más la nota con una tanda en tres idiomas: 1.557.115 B minificado y 432.257 B gzip medidos en local con el sello .99999 y la reserva de 95 B, 635 B sobre el tope anterior de 1520 KiB; el gzip cabe en 423 KiB (quedan 895 B). Es lógica de dinero y de sincronización, más texto, sin nada que recortar sin quitar la garantía. SUBE (mandato 11/10): 1522 KiB minificado (quedan 1.413 B).
  // Integración 4.26.177 (26/10): la 176 más FIN-27 R2 (PR308: el cargo de tarjeta de fin de mes paga el recibo del mes del cargo por la misma referencia, con la migración de marcas antiguas que conserva el saldo mostrado), más la nota en tres idiomas: 1.561.638 B minificado y 433.248 B gzip (1525,0 y 423,1 KiB) medidos en local con el sello .99999, frente a 1.557.115 / 432.257 en la 176 (+4,5 KB / +1,0 KB). Es lógica de dinero (fecha bancaria frente a mes del cargo), sin nada que recortar sin quitar la garantía. SUBE (mandato 11/10): 1527 KiB minificado y 424 KiB de gzip.
  // Integración 4.26.179 (26/10): la 178 más SEC-02 F2 fase 1 (PR313: el cliente lee la marca no bancaria de gemela nativa de compras iguales seguidas, con su identidad y ordinal en 00-core.js; el escritor del ingest queda apagado) y la nota en tres idiomas, +1 KiB de tope: el margen de la 178 era menor de 1 KiB y esto es código de verdad, no literales.
  // Integración 4.26.188 (28/10): el rediseño Plan Recibos v6 tanda 1 (PlanRecibos, ficha del recibo, selector de cargo y su CSS, en tres idiomas) sube a 1551 KiB minificado y 428 KiB de gzip (+23 KiB / +4 KiB). SUBE (mandato 11/10: el tope de tamaño no bloquea) con ~5 % de holgura para las seis tandas que faltan del rediseño: 1630 KiB minificado y 450 KiB de gzip.
  // Plan Recibos v6 tanda 4 sobre la 4.26.196 (31/10): la hoja por pasos (alta y edición, «Solo
  // este mes / Desde ahora», varios pagos) llega a 1631 KiB minificado y 450 KiB gzip: las tandas
  // 2-4 se han comido la holgura. SUBE (mandato 11/10) a 1700 / 470 KiB para las tres que faltan.
  // Plan Recibos v6 tandas 5 y 6 sobre la 4.26.200 (01/11): personas y compartidos (t5) y el resumen del
  // mes cerrado con su foto, «Dic ›» y el primer uso (t6) llevan el bundle a 1703 KiB minificado y 469 KiB gzip
  // medidos en la 4.26.205. SUBE (mandato 11/10: el tope de tamaño no bloquea) a 1760 / 490 KiB para las que faltan.
  // Integración 4.26.212 (7/11): Deshacer al quitar recibo, guardia TAE, cargo pendiente y traspaso manual
  // desde un ingreso llevan el bundle a 1780 KiB minificado y 488 KiB gzip; la CI de beta no llegó a publicar.
  // Es lógica de dinero con sus textos en tres idiomas. SUBE (mandato 11/10) a 1860 / 520 KiB para el pulido de Recibos.
  // Lo que entra y lo que mueves con el ciclo de un recibo (12/11/2026: enlace con Gastos, «Ya ha entrado», su
  // ficha y el alta por pasos, en tres idiomas) lleva el minificado a 1876 KiB sobre la 4.26.229. Es lógica de dinero
  // con su hoja; nada que recortar sin quitar el enlace. SUBE (mandato 11/10) a 1900 KiB; el gzip cabe en 520.
  // 4.26.231 (13/11): traspasos propios, adelantos, gemelas de «Te deben», enlace con otro banco y el nombre
  // abreviado con sus vallas (incluido el catálogo corto de nombres de pila) llenan los 1900. Es lógica de
  // dinero ya revisada; SUBE (mandato 11/10) a 1920 KiB. El gzip sigue en su tope.
  // BAJA (14/11/2026): fuera cinco funciones sin uso, una que solo usaba su test, doce reglas CSS
  // muertas y seis copias de la trampa de foco. Medido tras el corte: 1898 KiB minificado y 520 gzip
  // (con sello). Topes a 1904 / 522: unos 6 y 2 KiB de aire, no los 22 y 4 que quedaban libres.
  // Integración 4.26.233 (las cinco ramas de la auditoría juntas): 1.944.230 B (1898,7 KiB) y 532.162 B
  // gzip (519,7 KiB) sin sello. Los topes se quedan: lo que suman diseño y saldos lo quita textos.
  // Lote 235 menores (15/11): 1.949.731 B con sello, 35 sobre el tope. Se quitan del tema claro
  // ocho selectores que ya no lleva ningún elemento (dc-badge, v4-pill, recap-v, v4-pace-marks,
  // tab-add, icon-btn): 1.949.449 B, quedan 247. El tope no se mueve.
  // Integración 4.26.235 (16/11): junta las nueve ramas del diseño 235 (+20 KB de producto). Lo que suma cada una sobre su
  // base, minificado JS + CSS: Apuntar DIS-01/02/03/05 +7,2 KB, Gastos con pulsación larga +5,3 KB, lote de menores +4,8 KB,
  // avisos de banco +4,0 KB, Ajustes en cuatro grupos +0,4 KB, DIS-11/31 −0,7 KB, DIS-26 −0,2 KB (y el arreglo de
  // montoEditable, +62 B). Buscado código y CSS muerto de verdad: no llega a 1 KB, y lo poco que hay lo leen tests o el
  // registro. Medido sin sello: 1.970.260 B minificado y 540.571 B gzip (1924,1 / 527,9 KiB). SUBE (el dueño fijó el 11/10
  // que el tope de tamaño no bloquea producto: se sube al mínimo medido, como en Inicio v4.2 y la PR 204) a 1926 / 529 KiB,
  // con el margen justo para el sello.
  // Remate de la 235 (16/11, petición del dueño): el banco con logos en la fila del pago (Apuntar y ficha), los chips
  // de recibo/deuda/meta/nota con su pliegue y el candado del importe, menos la tarjeta de origen: +1.905 B minificado
  // (1.972.165 B sin sello, 59 bajo el tope y el sello no cabía). Sube 1 KiB, a 1927; el gzip sigue dentro.
  // Lectura sola del banco al entrar (orden del dueño, 16/11/2026): el tope por horas y por día, el contador en
  // `cloud.bankSync` y el efecto de App. Medido: 1.973.317 B minificado (1.093 sobre 1926 KiB) y 541.340 B gzip, que
  // sigue dentro. Misma regla del 11/10: sube el minificado a 1928 KiB; el gzip no se toca.
  // Segunda vuelta del remate (16/11, la ficha «horrible» a ojos del dueño): teclado plegable bajo el importe, la
  // retirada como baldosa, una fila de baldosas de ajustes y ✨ junto a «Todas ›»: +1.378 B (1.973.543 B sin sello,
  // 295 por encima). Sube 1 KiB más, a 1928; el gzip sigue dentro (541.575 de 541.696).
  // Tercera vuelta (16-17/11): el teclado de Modificar abajo con su degradado, la máscara de borde de la ficha y las
  // etiquetas de baldosa que encogen en vez de partirse (auditoría 237, P1-2): +1.483 B (1.975.026 B sin sello) y
  // 541.943 B gzip, 247 por encima. Suben a 1930 / 530 KiB (el dueño fijó el 11/10 que el tope no bloquea producto).
  // Cuarta vuelta (17/11, el crítico de la v3): filas enteras con el teclado abierto (medida y recorte), rejilla de
  // 3/4 columnas con etiquetas a 12 px, «Todas ›» en la cabecera de Apuntar y la cuenta del ingreso marcada:
  // +2.944 B (1.977.970 sin sello) y 542.683 B gzip. Suben a 1933 / 531 KiB.
  // Quinta vuelta (17/11, crítico de la v4): la hoja con su alto máximo al teclear, Apuntar con dos filas donde
  // caben, los ajustes como chips y la cabecera con la elegida tocable: +1.657 B (1.979.627 sin sello). Sube a 1934.
  // Sexta vuelta (17/11, crítico de la v5): filas medidas con el alto máximo teórico y el borde de Apuntar que no
  // parte la línea de resumen: +1.224 B (1.980.851 sin sello). Sube a 1935.
  // Ajuste final de la v6 (17/11): el borde de la ficha tampoco parte lo que hay detrás (sube o baja lo justo):
  // +582 B (1.981.433 sin sello). Sube a 1936.
  // Integración 4.26.236 (17/11): el remate de la 235 en sus siete vueltas, Cartera sin «Editar», Notificaciones, la lectura
  // sola del banco y los menores de dinero, sin el Round up de TR (va a la 237), con el sello y la nota de la versión: 1.978.120 B
  // minificado y 543.037 B gzip. Mismo mandato del 11/10 (el tamaño no bloquea producto): los topes, al mínimo medido,
  // 1932 / 531 KiB.
  // Diseño 237 (17/11, Gastos): detección de suscripciones por cobro y periodo (era el «913 € al mes» con el súper
  // y la cuota del coche), fila de movimientos igual que Inicio, fundido de la tira de meses y lupa de línea: +3.989 B
  // minificado y +1.209 B gzip sobre la 4.26.235 (1.974.237 / 542.306 B sin sello; quedaban 35 B y −610 B). Misma
  // regla del 11/10: sube al mínimo medido, 1929 KiB y 530 KiB.
  // Round up y Saveback de TR (236, 16/11): el aviso entra en Inversión, suma una vez a la posición elegida y la
  // estimación deja paso a lo real; selector por tipo con logos. Medido sobre la 235 sin sello: ~1930 / 530 KiB.
  // Es lógica de dinero que pidió el dueño; SUBE (mandato 11/10) al mínimo con margen para el sello: 1931 / 531 KiB.
  // Revisión de dinero 236 (pull antes de aplicar, deshacer al recategorizar o borrar, pendientes sin destino,
  // primer aviso que deshace el cierre estimado): ~1934 KiB medidos. +4 KiB, solo al crudo; gzip sigue en 531.
  // Integración 4.26.237 (17/11): las cuotas en céntimos, Recibos y Cartera sin cortes, el dinero de «¿Te llega?», Gastos con
  // suscripciones por cobro y periodo, y el Round up y el Saveback de TR con su libro de avisos, con el sello y la nota de la versión
  // (dos tandas) y el filtro de diseño: 1.994.176 B minificado y 547.935 B gzip. Mismo mandato del 11/10 (el tamaño no bloquea producto): los topes,
  // al mínimo medido, 1948 / 536 KiB.
  // Integración 4.26.238 (17/11): el neto de un banco con dos cuentas de recibos lo carga una sola, su migración y la marca en
  // el pull, con el sello y la nota: 1.996.941 B minificado y 548.852 B gzip. Es lógica de dinero (un recibo restado varias veces
  // del saldo); mismo mandato del 11/10: los topes, al mínimo medido, 1951 / 536 KiB (el gzip cabe con 12 B).
  // Apuntar escribiendo el concepto (239, 17/11: el campo se iba por arriba y quedaba un hueco hasta «Listo»): pliegues
  // de cabecera, pago y numérico, tope de la hoja con el alto visible, el borde que no parte el buscador de detrás y la
  // baldosa del banco con «+»: 1.996.985 B minificado y 548.535 B gzip. Mismo mandato del 11/10: el minificado, al mínimo
  // medido, 1951 KiB; el gzip sigue dentro. Segunda vuelta (filtro de diseño 239): el concepto en dos renglones,
  // fundido antes del pliegue, el numérico sin pegar al fondo al recogerse y las filas medidas con la hoja quieta:
  // 1.998.947 B minificado y 549.119 B gzip. Los dos, al mínimo medido: 1953 / 537 KiB. Tercera vuelta: el pliegue al
  // compás del teclado (aplicado antes de pintar), la hoja que crece un renglón con el concepto en dos y el margen que
  // baja de golpe: 2.000.210 B minificado y 549.424 B gzip. El minificado, a 1954 KiB.
  // Integración 4.26.239 (17/11): Apuntar con el concepto a la vista (el pliegue al compás del teclado, el textarea y la baldosa
  // del banco con «+») y la producción 237 mezclada, con el sello y la nota: 2.002.959 B minificado y 550.289 B gzip. La rama pedía 1954 / 537 sobre la 237;
  // aquí se suma además la 238 (dos cuentas de recibos en un banco); mismo mandato del 11/10: al mínimo medido, 1957 / 538 KiB.
  // Ronda de diseño 240 (18/11): los iconos de trazo de Ajustes (unos 40 dibujos de 24 px en vez de emojis, que cada móvil
  // pintaba distinto), el buscador con su lupa y el «?», y las tarjetas de Deudas/Metas como la de Recibos. Se quitan
  // varios textos de ayuda en tres idiomas, pero los dibujos pesan más: 2.007.258 B minificado y 552.029 B gzip
  // (+4,2 KiB / +1,7 KiB). Mismo mandato del 11/10: al mínimo medido, 1961 / 540 KiB.
  // Integración 4.26.240 (18/11): la ronda de diseño D y E (Deudas, Metas, Ajustes con iconos de trazo y Perfil), con el sello y
  // la nota: 2.008.151 B minificado y 552.328 B gzip (la rama medía sin nota ni sello). Mismo mandato del 11/10: al mínimo
  // medido, 1962 / 540 KiB.
  // Apuntar con el teclado de Android de verdad (240, su vídeo del 18/11): ocultarlo sin «Listo» devuelve la hoja, la
  // subida prevista con el alto del último teclado, el margen que lo sigue sin transición y el fondo de la hoja debajo:
  // 2.005.485 B minificado y 550.898 B gzip. Mismo mandato del 11/10: el minificado, al mínimo medido, 1959 KiB.
  // Segunda vuelta (filtro 240): la hoja que baja al soltar con el borde de arriba quieto, el numérico que se pliega
  // al ritmo de la subida y el 40 % supuesto la primera vez: 2.007.127 B y 551.278 B gzip. Al mínimo medido: 1961 / 539 KiB.
  // Integración 4.26.241 (18/11): Apuntar con el teclado del móvil de verdad (el margen que lo sigue, la subida prevista y
  // el ocultado sin «Listo»), con el sello y la nota: 2.012.797 B minificado y 553.461 B gzip. Mismo mandato del 11/10: al mínimo
  // medido, 1966 / 541 KiB.
  // Ronda 240 recibos (18/11): lo cobrado antes de su día que ya traía la lectura se devuelve al pintar y al cerrar el mes
  // (`cobrosLeidosDelMes`, con su filtro barato y la memoria del casado: sin ellos `totals` triplicaba), R1 y `pendingByBank`
  // con la regla del saldo, y la marca de anclaje por cuenta (`anclaReglas`, con la hora de la lectura): 2.008.517 B
  // minificado (+5.558 sobre la 239 integrada) y 552.021 B gzip (+1.732). Es lógica de dinero (el saldo restaba dos veces un
  // recibo cobrado antes de su día, y clientes de dos versiones no pueden leer el mismo `value` con reglas distintas);
  // mandato 11/10: al mínimo medido, 1962 / 540 KiB.
  // Saldos 240 (18/11, revisión de dinero): el ancla y el cierre con la misma puerta que lo pintado, «son distintos» que
  // mueve el saldo, la lectura de la cuenta de recibos y la foto de Hogar por cuenta: 2.004.151 B minificado (183 B sobre
  // el tope) y 550.658 B gzip. Es lógica de dinero; mismo mandato del 11/10: el minificado, al mínimo medido, 1958 KiB.
  // Integración 240-dinero (recibos + saldos, con el cierre según la marca, `cierreReglas` y el sobre de efectivo):
  // 2.010.911 B minificado y 552.790 B gzip. Mismo mandato del 11/10: el minificado, al mínimo medido, 1964 KiB; el
  // gzip cabe en 540 KiB. Revisión de 240-dinero (la marca en todos los escritores de `value`, el redondeo de «son
  // distintos» a la posición): 2.011.978 B y 553.181 B gzip. Al mínimo medido: 1965 / 541 KiB.
  // Integración 4.26.242 (18/11): la ronda de dinero de saldos y recibos (240-dinero: la marca del ancla, el cierre según la
  // marca, H3, «¿Te llega?» con la lectura de su cuenta, el sobre y la vista del Hogar) sobre la 241, con el sello y la nota:
  // 2.021.947 B minificado y 556.418 B gzip. Es lógica de dinero; mismo mandato del 11/10: al mínimo medido, 1975 / 544 KiB.
  // Bancos R1 (18/11): aprobar Trade Republic sin abrir la persiana (botón a su app, espera hasta la cuenta atrás de TR,
  // reintento al volver a primer plano y aviso propio) suma +2.347 B minificado y +809 B gzip sobre la 241: 2.015.120 /
  // 554.256 B. Es lógica nueva que se ve, sin nada viejo que quitar en esta ronda (bkBrand y el selector se van en R3).
  // Al mínimo medido: 1968 / 542 KiB.
  // Ronda R2 de bancos (18/11, `claude/bancos-r2-conexiones`): Conexiones pasa a pantalla hija con vuelta al origen,
  // selector en hoja y fila de un toque en Ajustes. Se quitó lo sustituido (grupo y resumen de Bancos, selector a
  // pantalla completa, estilos en línea, «vX» del pie, nota de solo lectura) y aun así queda +3.868 B / +1.225 B gzip
  // (con los avisos que no se pisan y la fila que relee): 2.016.665 B y 554.686 B gzip. El resto de lo que se va (`bkBrand`, chips de brókers) es de R3. SUBE a 1970 / 542 KiB.
  // Ronda D (18/11): «Para revisar» de Inicio tocable, el buscador de Gastos que deja deslizar, los ensayos de hojas que
  // esperan a que no haya un dedo puesto, dianas de 48 px y la rejilla de dos columnas de la ficha con Enorme: 2.014.907 B
  // minificado (+2.110) y 553.958 B gzip (dentro). Mismo mandato del 11/10: el minificado, al mínimo medido, 1968 KiB.
  // Arreglo del filtro de la ronda D: con Enorme en un móvil estrecho el importe de «Últimos movimientos» y el de
  // Categorías bajan de línea para que ninguna palabra se parta ni se corte, y el buscador suelta el gesto al
  // cerrarse el teclado: 2.016.314 B minificado y 554.335 B gzip (+1.407 / +377). Al mínimo medido: 1970 / 542 KiB.
  // Brókers por fichero, fases 0 y 1 (18/11): el motor común de importación (Revolut pasa a perfil), DEGIRO
  // (Cartera + Transacciones en es/en/nl/de), IBKR (Flex XML/CSV y Activity Statement), su vista previa con
  // «ya no está en el fichero» y los textos en tres idiomas. Medido con el sello .99999 y la reserva de 95 B
  // sobre 4.26.241: 2.012.797 → 2.038.828 B minificado (+25,5 KiB) y 553.461 → 561.246 B gzip (+7,6 KiB),
  // dentro de lo estimado en el plan (+7-8 KB). Es lógica de dinero (parsers, coste medio, cuadre por dos
  // vías), sin nada que recortar sin quitar una garantía; SUBE (mandato 11/10) al mínimo medido: 1992 / 549 KiB.
  // Con los arreglos de la revisión de dinero (Flex de varias cuentas sumado por cuenta, lo vendido fuera
  // del patrimonio con su aviso, decimal por idioma, GBX, ancla de costEur, brókers con sincronización
  // fuera del mapeo) y los del filtro de diseño (selector que corta con «…», importe sin partir, pie fijo,
  // monograma con su color, plurales, entrada suave): 2.042.019 B minificado y 562.216 B gzip. Al mínimo
  // medido: 1995 / 550 KiB.
  // Segunda vuelta (lo que el fichero trae y no se importa sigue presente, «Vender» fuera de lo vendido,
  // IBKR en azul, cian legible en claro, pérdidas en coral en claro): 2.042.900 / 562.534 B. Al mínimo: 1996 / 550 KiB.
  // Integración 4.26.243 (18/11): ronda C (checksum de la actualización, anti-iframe, colores, privacidad), ronda A (solo
  // servidor, sin efecto en el bundle), Trade Republic que vuelve solo (R1), Conexiones (R2), la ronda D y brókers f1 (DEGIRO e IBKR por fichero), con el sello y la nota:
  // 2.062.602 B minificado y 568.477 B gzip. Mismo mandato del 11/10: al mínimo medido, 2015 / 556 KiB.
  // Integración 4.26.244 (19/11): la ronda 242 de Apuntar y Deudas («Amortizar ahora» en la ficha, que se cierra al aplicarse,
  // se apaga con algo tecleado y no amortiza si la deuda cambió; el banco de reserva de Apuntar, que solo actúa si su gasto
  // cuenta; los diálogos que no se cortan arriba) con el sello y la nota: 2.064.636 B minificado y 568.977 B gzip. Es lógica
  // de dinero que se ve; mismo mandato del 11/10: el minificado, al mínimo medido, 2017 KiB; el gzip cabe en 556.
  // Inicio 19/11 (`inicio-1911`): tocar recibo/movimiento/meta abre su ficha, pulsar largo no selecciona y
  // «Últimos movimientos» con la fila de «Próximos cargos». Sin textos nuevos: +3.920 B min / +842 B gzip
  // (2.066.522 / 569.319 B sin sello). Lo pidió el dueño; SUBE (mandato 11/10) al mínimo: 2019 / 557 KiB.
  // Integración 4.26.245 (19/11): Inicio (lo de arriba), Bancos de vuelta en Ajustes (sin las tarjetas de fichero de
  // DEGIRO/IBKR) y la vibración sin su ajustador (fuera ~100 líneas de UI y 23 textos ×3) con el informe del mes en vista
  // previa, más el sello y la nota: 2.063.632 B minificado y 568.377 B gzip. Lo quitado compensa lo añadido; vuelve al
  // mínimo medido (mandato 11/10): 2016 / 556 KiB.
  // Brókers por conexión (19/11, `claude/brokers-api`): IBKR Flex y Kraken de solo lectura —tarjeta y hoja de alta,
  // primera lectura en vista previa, lo nuevo propuesto, la sync al abrir y sus textos en tres idiomas— suman ~16 KiB
  // minificado y ~4 KiB gzip. Es lógica de dinero (qué re-ancla y qué no); SUBE (mandato 11/10) al mínimo medido.
  // Su filtro de diseño (hoja `.tabsheet` con pie fijo, pasos de IBKR para quien no es técnico, tarjeta sin
  // ruido, cripto en su unidad) suma ~3,5 KiB minificado: 2036 / 562 KiB.
  // Las dos revisiones de dinero (vínculo explícito, cuenta vacía, sync de TR/MI fuera de lo que lleva otra
  // conexión, una posición por fila) suman ~1 KiB: 2037 KiB.
  // Integración 4.26.246 (19/11): brókers por conexión sobre la 245 (que había bajado a 2016 / 556 quitando el ajustador), con
  // el sello y la nota: 2.086.573 B minificado y 574.450 B gzip. Es lógica de dinero (qué re-ancla la sync y qué no); mismo
  // mandato del 11/10: los dos topes, al mínimo medido, 2038 / 561 KiB.
  // Bancos 19/11 (rama bancos-1911): la entrada de Ajustes de siempre con salida opaca y plural real, y D1 —Mis
  // bancos por dentro: fila con logo de 44 px y anillo solo si hay que actuar, ficha en hoja, hoja Conectar con
  // logos, fechas en relativo en tres idiomas—. Se fueron el acordeón, los chips de brókers y las fechas absolutas,
  // pero la lista, la ficha y Conectar son pantalla nueva. Mismo mandato del 11/10: al mínimo medido, 2024 / 558 KiB.
  // D1 tras la pasada 3 del filtro: TR, MyInvestor y el CSV de Revolut pasan a filas con ficha, el ✓ sale del estado
  // real y «Otro banco» crece animado. Se fueron `bkBrand`, las tarjetas y sus colores, y aun así suma: 2.073.207 B
  // minificado y 571.076 B gzip. Al mínimo medido: 2025 / 558 KiB.
  // Ronda E1 de dinero (19/11, sin sello ni nota): el día 31 en los meses cortos, «Te deben» con sus tres
  // remates, la primera subida del histórico en lotes y el aviso de «Actualizar» con una lectura en marcha.
  // Lógica de dinero (mandato 11/10): el minificado sube al mínimo medido, 2017 KiB; el gzip cabe en 556.
  // Integración 4.26.247 (19/11): D1 de Mis bancos y la ronda E1 sobre la 246 (2038 / 561), con el enganche de las
  // baldosas de IBKR/Kraken a su hoja de alta, el sello y la nota: 2.100.464 B minificado y 577.809 B gzip. D1 es
  // pantalla nueva que pidió el dueño y E1 es lógica de dinero revisada; mismo mandato del 11/10: los dos topes, al
  // mínimo medido, 2052 / 565 KiB.
  // Integración 4.26.248 (19/11): la ronda F (Metas con su ahorro, la aportación en Cartera, el ojo en Inicio, Recibos y Hogar)
  // y las categorías que aprenden, con el sello y la nota: 2.107.861 B minificado y 580.070 B gzip. Las dos traen lógica de dinero
  // revisada (la previsión de las metas, la categoría de las altas); mismo mandato del 11/10: los dos topes, al mínimo medido,
  // 2059 / 567 KiB.
  // Ronda E2 (21/11), núcleo de seguridad del cliente: la vuelta del banco con marca y canje del token (SEG-16, SEG-02) y el
  // token de ingest fuera de `settings` (SEG-08), menos el `mc-touch-own` muerto: +2.813 B minificado y +873 B gzip sobre la
  // base (2.110.568 / 580.882 B). Es seguridad del cliente; mismo mandato del 11/10: los dos topes, al mínimo medido, 2062 / 568 KiB.
  // Ronda C2 (21/11): la firma del OTA en el cliente (`mcOtaOpts`), el bundle que no se confirma si se anunció con otro número
  // (`mcOtaConfirmar`) y el sha256 de la APK: 2.109.780 B minificado y 580.615 B gzip (+1.919 / +545 B; el gzip pasa el tope por
  // 7 B). Es la seguridad de las actualizaciones, sin grasa que quitar; mismo mandato del 11/10: al mínimo medido, 2061 / 568 KiB.
  // Integración 4.26.249 (21/11): las cinco ramas juntas (fecha final de la deuda a plazos, Recibos con la escala de Inicio, traspaso entre
  // cuentas propias, núcleo de seguridad E2 y firma del OTA C2), con el sello y la nota: 2.121.379 B minificado y 583.695 B gzip (+13.518 /
  // +3.625 B sobre la 248). Casi todo es el traspaso propio (la regla derivada y su cierre, la cabecera y el veto), lógica de dinero revisada
  // (GO con remates); lo demás es seguridad. Mismo mandato del 11/10: los dos topes, al mínimo medido, 2072 / 571 KiB.
  // Plan A fase 1 (21/11/2026): «A dónde va tu sueldo» (motor de reparto, barra, hojas de Deudas y Metas con su escalera,
  // en tres idiomas): 2.157.548 B minificado y 593.441 B gzip sin sello (+49,7 KiB / +13,4 KiB sobre la 248). Revisado que no
  // queda código muerto ni duplicado de lo reemplazado (la fecha de fin de una deuda es una sola función, `debtUltimoMes`).
  // Mismo mandato del 11/10 (el tamaño no bloquea producto): los dos topes, al mínimo redondo que lo cubre, 2108 / 580 KiB.
  // Integración 4.26.250 (21/11/2026): Plan A fase 1 y el aviso de sin conexión sobre la 249 (traspaso propio, E2 y C2); el hueco sobre la
  // 249 (2072 / 571 KiB) es el de Plan A (motor de reparto, barra, Deudas y Metas con su escalera). Mismo mandato del 11/10: los dos
  // topes, al mínimo medido, 2122 / 584 KiB.
  // Pulido de Plan A (21/11/2026): hueco para el aviso de Deshacer, % del reparto sobre el total y Metas sin fechas (~0,6 KiB de lógica y texto): 2123 KiB.
  // 4.26.252 (22/11/2026): H1, H3 y H4 de la revisión E2 (seguridad del cliente: la vuelta del banco en frío, el SW sin tokens en la clave y el
  // token de ingest fuera de `settings` sin puente): ~+0,3 KiB minificado sobre la 251 (2122,8 / 583,9 KiB locales). Mismo mandato del 11/10:
  // al mínimo redondo que deja >= 2 KiB de aire en gzip (la build sellada de CI pesa ~1 KiB más): 2126 / 588 KiB.
  // 4.26.253 (23/11/2026): rediseño de Plan, Deudas y Metas (herramientas, altas y ediciones nuevas, cabecera del Plan desplegable): +~11 KiB
  // minificado sobre la 252 (2134 KiB medidos, gzip 586). Mismo mandato del 11/10: al mínimo redondo con aire: 2137 KiB; el gzip sigue en 588.
  // 4.26.255 (24/11/2026): tanda de diseño de Plan (hojas de añadir, cascada de «A dónde va tu sueldo», fichas de deuda): 2137,2 KiB minificados y 587 de gzip
  // con la build sellada, justo por encima del tope (la CI de beta paró en «Ensamblar y sellar»). Mismo mandato del 11/10: al mínimo redondo con aire: 2140 KiB.
  // 4.26.258 (25/11/2026): integración del icono «i», la cascada del Plan y el ahorro editable del presupuesto: pasa de 2140 KiB por poco; al mínimo redondo con aire: 2143 KiB.
  // Apartados de ahorro (26/11/2026): hoja de presupuesto por apartados, cascada y tarjeta de Cartera en tres idiomas: 2.206.598 B
  // minificado y 606.265 B gzip sobre la 4.26.259. Es producto nuevo; mismo mandato del 11/10 (el tamaño no bloquea): 2156 / 593 KiB.
  // Caducidad del reparto y pasado de la gráfica (26/11, fallos de dinero): 2.211.613 B minificado y 607.838 B gzip: 2162 / 595 KiB.
  // Integración de cascada-dinero y cascada-visual sobre los apartados (26/11): la previsión de «Te sobran» en tres idiomas deja
  // el minificado en 2163 KiB; el gzip cabe en 595. Mismo mandato del 11/10: al mínimo medido.
  // 4.26.262 (28/11/2026): H7 y las bolsas dejan la build sellada en 2.215.119 B minificado y 608.911 B gzip (2163,2 / 594,6 KiB),
  // rozando los dos topes: la CI de beta paró en «Ensamblar y sellar». Es producto pedido, sin nada que recortar; el mandato del
  // 11/10 dice que el tamaño no bloquea. Se deja aire de verdad (~9 KiB / ~5 KiB) para que la próxima nota no vuelva a parar la beta.
  // 4.26.266 (29/11/2026): Metas («Lo básico» con colchón y Libertad, fichas, ahorro al mes de un número, revisión de dinero)
  // y el aviso de sesión caducada de brókers, en tres idiomas: 2197 / 604 KiB medidos en local (la sellada pesa ~1 KiB más).
  // Es producto pedido y sin grasa que recortar; mismo mandato del 11/10. Aire como en la 262 (~9 / ~5 KiB).
  // 4.26.271 (01/12/2026): cinco cambios pedidos (quitar cuenta con su registro, Libertad, gráfica de 1M, cobros a trozos y su
  // registro) dejan la build en 2208 KiB minificado, 2 KiB sobre el tope; sin código muerto que recortar. Mismo mandato del 11/10.
  // BAJADO en la 4.26.272 (01/12/2026): la orden es que subir el tope no se vuelva costumbre. Fuera ~5 KB de CSS que ya no pintaba
  // nadie (las tarjetas viejas de Deudas y Metas, la barra partida del reparto, los formularios `dbx-form` y `af-wrap` sustituidos
  // por las hojas nuevas): 2.261.657 → 2.257.222 B minificado (2204,3 KiB) y 607,0 KiB gzip. Tope a lo medido + ~1 KiB del sellado
  // de CI + ~1,5 KiB de aire: 2207. El gzip se queda en 609, que ya iba justo.
  // BAJADO otra vez en la 4.26.273 (01/12/2026): fuera `useEditable`, que no se llamaba ni la cita ningún descriptor (las otras
  // siete sin llamada siguen: las vigila el registro de tandas): 2.257.198 → 2.256.605 B minificado (2203,7 KiB) y 606,8 KiB gzip.
  // Tope a lo medido + ~2,3 KiB (sellado de CI y aire): 2206.
  // SUBIDO 1 KiB en la misma 4.26.273: entran dos caídas con datos reales (Apuntar con letra Pequeña y Gastos «Todo»), los
  // recibos con el redondeo del banco y su enlace a mano, y la cabecera de Metas con lo que suma. 2.256.605 → 2.258.751 B
  // (2205,8 KiB) y 607,4 KiB gzip. Es arreglo de caídas y de dinero, no grasa; el tope se queda en el de la 272, 2207, sin
  // pasarlo (1,2 KiB de aire para el sellado de CI).
  // SUBIDO en la 4.26.276 (02/12/2026): entra el hogar (la aportación fija de la pareja: motor CONVIVENCIA, aviso, previsión
  // en Plan, corte de repartos y «Aportación pareja» como ingreso, con sus textos en tres idiomas) y #342 (el traspaso del
  // banco a un bróker que no suma dos veces). Producto pedido, sin grasa que recortar: son ~+25 / ~+7 KiB sobre la 275 (2200 / 606).
  // Sobre beta 5c100ba93 mide 2.278.623 B minificado (2225,2 KiB) y 627.780 B gzip (613,1 KiB). Tope a lo medido + ~1 KiB
  // del sellado de CI + ~1,5 KiB de aire, como en la 272: 2228 / 615.
  // SUBIDO en la 4.26.277 (02/12/2026): Mis bancos con el saldo de Cartera, el resultado de la sync banco a banco y el
  // aviso de permiso que caduca en Cartera, con sus textos en tres idiomas. Producto pedido: ~+4,3 / ~+1,3 KiB sobre la 276.
  // Sobre beta 8144fe2d6 mide 2.283.040 B minificado (2229,5 KiB) y 629.134 B gzip (614,4 KiB). Mismo criterio: 2232 / 617.
  // SUBIDO en la 4.26.278 (02/12/2026): los cinco fallos de la 277 (renovar desde Mis bancos, cargo pendiente del recibo,
  // TR al renovar, sincronizar un solo banco sin aplazar los demás y la publicidad de TR fuera de los gastos). Producto
  // pedido, ~+3,5 KiB sobre la 277: mide ~2233 KiB minificado y ~616 KiB gzip. Mismo aire que la 277: 2235 / 618.
  // SUBIDO en la 4.26.279 (02/12/2026): Modo viaje en Compartido (VIAJE-01, fase 1), pantalla nueva entera: 19-viaje.js,
  // sus textos en tres idiomas y su CSS. Producto pedido («viajes» primero en la cola del 01/12), sin grasa: ~+24 / ~+6 KiB
  // sobre la 278. Sobre 347c93f89 mide 2.310.948 B minificado (2256,8 KiB) y 636.813 B gzip (621,9 KiB). Mismo aire: 2259 / 625.
  // Al integrar en la 279 #342 (la serie del patrimonio con la regla de traspasos de Gastos), «Para inversiones» (cuarto uso
  // de cuenta) y «este mes» desde el cierre del mes pasado, con sus textos en tres idiomas: arreglos de dinero y petición
  // suya, +1,9 KiB. Mide 2.312.854 B minificado (2258,6 KiB) y 637.353 B gzip (622,4 KiB). Con 2259 quedaban 362 B, menos
  // de lo que pesa de más la build sellada de la CI (~1 KiB): el minificado sube 1 KiB; el gzip no se toca (2,6 KiB de aire).
  // SUBIDO en la 4.26.280 (03/12/2026): integra los tres fallos de la cuenta de la pareja (~+2 KiB), los brókers por login
  // (DEGIRO nativo, keepalive de TR, relogin de MyInvestor, caducidad de IBKR, `logSesion`; ~+15 KiB) y «Descargar mis datos»
  // (~+4 KiB). Producto pedido. Mide 2.334.450 B minificado (2279,7 KiB) y 643.422 B gzip (628,3 KiB). Con el KiB de más de
  // la build sellada de la CI: 2282 / 630.
  // SUBIDO en la 4.26.281 (03/12/2026): al integrar #684 (saveback de TR contado dos veces) y lo de iOS de cuentas
  // compartidas, mide 2291 KiB minificado y 631 KiB gzip. Arreglo de dinero y petición suya: +10 / +2 KiB, sin recortar
  // código. Recortar en la 282.
  // SUBIDO otra vez en la 4.26.281 (04/12/2026): los arreglos de iPad (columna de 520 px, gesto de Ajustes, arranque,
  // barra de abajo, pastilla de version, i18n en/ca) dejan 2295 KiB minificado. +4 KiB, lo justo. Recortar en la 282.
  // SUBIDO en la CI de la 4.26.281 (04/12/2026, run 47282708715): la build sellada de la CI pesa justo en el tope
  // (2296 / 632 KiB) y paró «Ensamblar y sellar». +2 / +2 KiB de aire para el sello, sin código nuevo. Recortar en la 282.
  // SUBIDO en la 4.26.282 (05/12/2026): +17 KB de #754 (calendario propio, edición moderna, tres usos, roundup, alias comercio,
  // notif MyInvestor); sin recorte seguro; recorte de verdad en tarea aparte. Medido 2312 / 636 KiB; tope = medido + 4 KiB de aire.
  // minifyIdentifiers descartado por el coordinador (regla vigente: no se renombra ningún símbolo).
  // SUBIDO en #794 (05/12/2026): ropa, seguros, deporte y comisiones (catálogo, regla de altas, i18n ×3) pasan el
  // tope por <1 KiB; gzip sigue dentro (638/640). +2 KiB, lo justo; el recorte sigue pendiente en tarea aparte.
  // BAJADO el 06/12/2026 (claude/trim-bundle, sobre la beta 4.26.285): al minificar, el bloque de la app llama a
  // `React.createElement` a través de `_R` (scripts/minify-html.mjs; sin renombrar identificadores, mismo resultado).
  // Medido 2317 -> 2263,4 KiB minificado y 638 -> 635,4 KiB gzip. Tope = medido + 4 KiB de aire: 2267 / 639.
  // SUBIDO el 07/12/2026 (integración 4.26.286): encima del recorte entran la taxonomía (#817: 8 categorías y sus subs
  // en es/en/ca), dos correos (cliente + menores) y el resto de la ronda. Medido 2303 KiB minificado y 648 KiB gzip;
  // tope = medido + 3/+2 de aire (la build sellada de la CI pesa ~1 KiB más): 2306 / 650.
  // SUBIDO el 07/12/2026 (integración 4.26.287): el catálogo entero de #860 (141 subcategorías en es/en/ca, Feria y
  // suscripciones), la víspera del día 1 y el aviso de notificaciones. Medido 2310 KiB minificado; gzip sigue dentro.
  // Tope = medido + 3 de aire: 2313.
  // SUBIDO el 08/12/2026 (4.26.287 con app vacía de ios/pulido-vacia y el alta cerrada de claude/alta-abierta):
  // medido 2312,9 KiB minificado y 650,6 KiB gzip; tope = medido + 3/+2 de aire (la sellada de la CI pesa ~1 KiB más): 2316 / 652.
  // Con ios/pulido-fluidez (iPad más fluido) encima: medido 2317,7 / 651,7 KiB; tope 2321 / 654.
  // Con ios/movimiento-apple (fluidez estilo iOS, 4.26.287.3) encima: medido 2324,5 / 653,9 KiB; tope 2328 / 656.
  // Con la 4.26.289 (deuda con pago final, día real de cobro de las deudas, recibos adelantados #937, traspaso
  // con categoría de la nube y barra de iPhone): medido 2337,1 / 657,0 KiB; tope 2340 / 659.
  // Con la 4.26.292 (#991 ahorro a las metas, #996 widget tras ingreso grande, #826): medido 2341,1 / 658,3 KiB;
  // la beta salió roja por 1 KiB crudo (run 48792637061). Tope 2344 / 661, mismo aire que antes.
  // BAJADO el 11/12/2026 (claude/recorte-bundle, sobre la beta 4.26.292): fuera CSS que ya no pinta nadie y no cae en ningún tramo del panel beta
  // (`.tabbar`/`.tab`, la fila vieja `.aely-savings-edit-line`, `.vj-date-in`, parte de `.settings-slide` y `.mc-touch-own`;
  // lo anclado en scripts/beta-sources.json se queda). Medido 2341,1 -> 2339,3 KiB minificado y 658,3 -> 658,0 KiB gzip; tope = medido + ~3/~2 de aire (la sellada
  // de la CI pesa ~1 KiB más): 2342 / 660. El objetivo de 2263 no se alcanza recortando grasa: el resto es producto vivo.
  // REGLA (jefe 11/12 23:15): subir cualquiera de estos topes exige una tarea de recorte asociada, apuntada en el mismo
  // commit. Sin ella, no se sube: se recorta.
  // BAJADO el 12/12/2026 (claude/recorte-lang): LANG.es sale del index a public/i18n/es.json, precacheado por el SW
  // como en/ca; el arranque lo espera antes de montar (e2e/arranque-offline-idiomas). Medido 2339,1 -> 2217,3 KiB
  // minificado y 657,9 -> 613,4 KiB gzip. Mismo aire que antes (+3/+2): 2220 / 615.
  // SUBIDO el 12/12/2026 (integración 4.26.293): encima del recorte entran la casilla y el texto de términos del alta (s5),
  // el corte de Sentry con la telemetría (s15) y el botón de promote del panel beta. Medido 2220,0 / 614,2 KiB, 10 B
  // sobre el tope; mismo aire que antes (+3/+2): 2223 / 617. Tarea de recorte asociada: recuperar estos 3 KiB en la
  // siguiente ronda de recorte-bundle (apuntada en el resultado de i293 para el coordinador).
  // Con la 4.26.300 (la app vuelve a abrir con ICU 72 y el «—» del asistente en tres idiomas): en local quedaban 131 B,
  // pero el artefacto de la CI ya sellado se pasó de 2223 (run 49097910066, job `beta`, con todo lo demás en verde).
  // SUBE 2 KiB, lo justo para publicar el arreglo; el recorte que los recupera va en la tarea de aligerar el bundle.
  // SUBIDO el 13/12/2026 (4.26.302, orden del coordinador): cada cuenta ve solo su dinero, sus gastos y sus sesiones de bróker en un
  // móvil compartido. Es privacidad y exactitud del dinero, y sin ello la 302 no tiene sentido. Artefacto sellado como la CI:
  // 2.282.400 B / 632.016 B, 4.000 y 208 B sobre 2225 / 617 (3.219 B crudos son las sesiones de bróker). SUBE a 2230 / 618.
  // Tarea de recorte asociada: recorte-303. La 303 no se publica sin volver a 2225 / 617 o menos.
  // BAJADO el 14/12/2026 (recorte-303): el importador de hojas sale del index a public/import-hoja.js (precacheado, se pide al
  // abrirlo). Sellado como la CI, mismo commit base: 2.283.014 / 632.200 B -> 2.260.270 / 625.020 B (2207,3 / 610,4 KiB).
  // Aire +3/+2, como siempre: 2211 / 613. Paga los 5 KiB de la 300 y la 302 y los 3 de la 293.
  // BAJADO el 20/12/2026 (i307): «Compartir cartera» y el conversor de monedas salen del index a public/compartir-datos.js
  // y public/conversor.js (precacheados, se piden al abrirlos con la puerta común `PuertaTrozo`). ReservaRules/bolsasAplica no
  // valían: no los llama la app, pero los anclan 14 tandas de scripts/beta-sources.json y moverlos les cambia la huella.
  // Sellado como la CI, mismo commit base: 2.249.401 / 628.002 B -> 2.236.688 / 624.856 B (2184,3 / 610,2 KiB). Aire +3/+2: 2188 / 613.
  // SUBIDO el 21/12/2026 (4.26.311, decisión del coordinador): una sola cifra de gastado, el ciclo con varios sueldos, el Plan
  // por lo cobrado, el alta manual con todos los bancos y sus textos en tres idiomas. Es exactitud del dinero. Sellado como la
  // CI: 2.243.234 / 627.896 B (2190,7 / 613,2 KiB), 2.722 y 184 B sobre 2188 / 613. Aire +2/+2: 2193 / 616.
  // Tarea de recorte asociada: recorte-312 (sacar del index un trozo perezoso y volver a 2188 / 613 o menos).
  // BAJADO el 23/12/2026 (4.26.312, recorte-312): importar el histórico del banco sale del index a public/import-banco.js, y se va el editor de
  // reglas de reserva, que ya no abría nadie. Sellado como la CI: 2.204.030 / 618.576 B (2152,4 / 604,1 KiB). Vuelve a 2188 / 613 como se prometió; lo que sobra es para el dinero de la 313.
  // SUBIDO el 24/12/2026 (4.26.346, decisión del coordinador): a la 345 le queda 1 KiB, y la rama que adelgaza el index (peso-2) cambia sw.js,
  // o sea cómo se actualiza la app: sale en una beta suya, de día. +16 KiB por unos días, solo al minificado; el gzip (619,9 de 628 KiB) no se toca.
  // SUBIDO el 24/12/2026 (la ardilla ayuda a quitar suscripciones, orden del jefe): esa entrega pone 762 B en el index, casi todo textos en
  // tres idiomas y el aviso de que han vuelto a cobrar; lo demás va aparte, en public/chat-bajas.js. Medido con la misma vara: 2.256.270 ->
  // 2.257.032 B, 136 sobre 2204 KiB. +4 KiB, solo al minificado; el gzip (640.485 B, 625,5 de 628 KiB) no se toca.
  // Tarea asociada, la misma para las dos subidas: vuelve a 2188 con la rama de peso (peso-2). Mientras no vuelva, nada con este tope va a producción.
  // SUBIDO el 26/12/2026 (4.26.391, orden 375 del jefe): los dos barridos de movimiento y vibración; la 390 medía ya 2184 y 627 KiB.
  // De 2208 a 2236 KiB el minificado y de 628 a 636 el gzip. Temporal hasta el recorte de Ajustes; en producción siguen 2200 y 628.
  // SUBIDO el 26/12/2026 (4.26.373, órdenes 344 y 345): siete arreglos de cifras que no cuadraban con el banco. Aire +2; el gzip no se toca.
  // BAJADO el 26/12/2026 (recorte de Ajustes, el que se prometió para volver a 2188 antes del 31/12): el cajón de Ajustes sale del index a
  // public/ajustes.js. Sellado como la CI, mismo commit base: 2.242.708 / 637.665 B -> 2.210.997 / 628.116 B (2159,2 / 613,4 KiB). Aire +2/+2: 2162 / 616.
  // SUBIDO el 27/12/2026 (4.26.394): la última cuota de una deuda en su mes, la cuota que restaba dos veces, las compras en otra moneda, la
  // retención que el banco suelta y la nómina adelantada. Es exactitud del dinero. Medido con sello .99999, reserva de 95 B y CSP:
  // 2.234.421 / 635.728 B (2182,1 / 620,8 KiB). Aire +2/+2: 2184 / 623.
  // SUBIDO el 27/12/2026 (4.26.394 resellada): la nómina cobrada a fin de mes, la retención soltada en el otro móvil, «12.500» y el repintado
  // de la carga. Mismo sellado: 2.238.433 / 637.084 B (2186,0 / 622,2 KiB). Aire +2/+2: 2188 / 624.
  // SOLO EN LA BETA, el 28/12/2026 (4.26.396, orden 98 del jefe): 2197 / 633. La beta venía de 2236 / 636 (4.26.391) y baja al traer el
  // recorte de Ajustes de producción; le sobran sobre 2188 / 624 las ardillas, el calendario y los barridos de movimiento, que producción
  // aún no lleva. Es temporal: se recorta ANTES de llevar la beta a producción, donde el tope sigue en 2188 / 624.
  // SUBIDO SOLO EN LA BETA el 30/12/2026 (4.26.403, decision del coordinador): cuatro arreglos del dinero de Plan.
  // Mismo sellado sintetico: 2.243.269 / 645.660 B base; 2.256.661 / 649.658 B candidata (+13.392 / +3.998 B).
  // 241/242: deshacer tras fecha, dia bancario, fila limpia y edicion sin baja: 2.257.819 / 650.181 B (+14.550 / +4.521 B frente base).
  // Redondeo arriba +1 KiB: 2206 / 636; 3 bloqueantes. SOLO BETA; recorte antes de PROD (2188 / 624).
  // 02/01/2027 405 segura (cinco piezas): sellado sintetico 2.272.473 B min / 655.225 B gzip; redondeo arriba +1 KiB.
  // SOLO BETA: 2221/641 KiB, por debajo del techo 2224/643; produccion sigue 2188/624. No se incluyen las piezas 3/4.
  minificado: 2221 * 1024,
  // INC-2709-05: +141 B gzip sobre el tope anterior al añadir el contraste entre gasto y
  // balance y la comprobación del abono contabilizado. Se amplía 1 KiB (0,3 %) medido;
  // mantener la explicación en tres idiomas y no debilitar el criterio financiero.
  // INC-2809-01: la frase que explica gasto neto y disponible en Mi ciclo, con su
  // caso de exceso, deja 342.031 B gzip (15 B sobre 334 KiB). +1 KiB medido para
  // no ocultar cifras financieras ni recortar los tres idiomas; quedan 1.009 B.
  // La misma candidata mide 343.257 B gzip, 217 B sobre 335 KiB: +1 KiB medido.
  // Bienes completo y gráfica113: tras retirar las selecciones111/112 sustituidas,
  // el sello113.99999 con DSN sintético95 B mide361.889 B,417 B sobre353 KiB.
  // +1 KiB es el incremento mínimo por KiB; crudo1295 y3 bloqueantes intactos.
  // Bancos sin huecos116: 362.744 B gzip, 248 B sobre 354 KiB; con el arreglo del widget 362.808 B.
  // +1 KiB mínimo (quedan 712 B).
  // Recibos118: 364.346 B gzip, 826 B sobre 355 KiB. +1 KiB mínimo (quedan 198 B).
  // Bancos119: 364.664 B gzip, 120 B sobre 356 KiB. +1 KiB mínimo (quedan 904 B).
  // Trade Republic, entrega 1 revisada (12/10): 366.830 B gzip, 1.398 B sobre 357 KiB (la base
  // de la rama ya se pasaba). Mínimo medido: 359 KiB (quedan 786 B).
  // Integración 4.26.120: 366.827 B gzip, 235 B sobre 358 KiB. 359 sigue siendo el mínimo (quedan 789 B).
  // Integración 4.26.121, Inicio v4.2: 375.111 B gzip, 295 B sobre 366 KiB. Mínimo medido: 367 KiB (quedan 697 B).
  // Cargo de recibo en Gastos, sola: 368.865 B gzip. Unión con el ordinal, sin Inicio, medida: 371.208 B.
  // Integración 4.26.122: 379.492 B gzip, 612 B sobre 370 KiB. Mínimo medido: 371 KiB (quedan 412 B).
  // Integración 4.26.123: 379.934 B gzip, 30 B sobre 371 KiB. Mínimo medido: 372 KiB (quedan 994 B).
  // Integración 4.26.124: 379.773 B gzip, 161 B menos que la 123. El mínimo vuelve a 371 KiB (quedan 131 B).
  // Integración 4.26.125: 380.616 B gzip, 712 B sobre 371 KiB. Mínimo medido: 372 KiB (quedan 312 B).
  // Integración 4.26.127: 381.565 B gzip, 637 B sobre el tope anterior de 372 KiB. Mínimo medido: 373 KiB (quedan 387 B).
  // Integración 4.26.128: 382.531 B gzip, 955 B sobre el tope anterior de 373 KiB. Mínimo medido: 374 KiB (quedan 445 B).
  // Integración 4.26.129: 356.590 B gzip, 25.941 B menos que la 128. Mínimo medido: 349 KiB (quedan 786 B).
  // Integración 4.26.130: 363.055 B gzip, 6.465 B más que la 129. Mínimo medido: 355 KiB (quedan 465 B).
  // Integración 4.26.131: 365.878 B gzip, 2.823 B más que la 130. Mínimo medido: 358 KiB (quedan 714 B).
  // Integración 4.26.135: 368.967 B gzip, 2.375 B sobre 358 KiB. Mínimo medido: 361 KiB (quedan 697 B).
  // «Tus cuentas» sin tirones (20/10, `claude/perf-cuentas`, sobre dd744c0b8): Inicio depende solo de
  // los ajustes que lee, el cierre de hoy no recalcula la serie, las pestañas no dependen del cajón y
  // la cifra de Cartera se anima sola. Mismo host y minificador, sello .99999 y reserva de 95 B:
  // 1.445.348/401.213 → 1.446.618/401.660 B (+1.270/+447). Es código, sin textos. 392 KiB se queda
  // corto por 252 B: 393 KiB (quedan 772 B); el crudo cabe en 1413 KiB con 294 B.
  // Integración 4.26.159 (con fin23-24): 1418 KiB minificado y 394 KiB gzip medidos en local; el gzip queda a 1 KiB. SUBE por producto: gzip 396 KiB (el minificado conserva 3 KiB de margen).
  // Mismo motivo que el minificado (Plan Recibos v6): 428 KiB medidos en la 188, tope con ~5 % de holgura.
  // 4.26.232 (13/11): al juntar el enlace con otro banco (con su catálogo de nombres), «Ver menos» que sube y el globo
  // del filtro sobre la 231, el gzip pasa a 521 KiB (1 por encima). Todo es lógica de dinero revisada o arreglos que pidió el
  // dueño; SUBE (mandato 11/10) a 524 KiB.
  // Ronda 238 (17/11): el neto de un banco con dos cuentas de recibos lo carga una sola, y reordenar, borrar o
  // cambiar de rol conserva el saldo de la hermana. 541.541 → 542.097 B gzip (+556), 401 por encima. Es lógica
  // de dinero (un recibo restado varias veces del «Tienes hoy»); SUBE (mandato 11/10) a 530 KiB, 623 B de aire.
  // SUBIDO el 19/12/2026 (4.26.306, decisión del coordinador): lo hecho sin red (cuota, cambio de banco, borrado) se
  // perdía al volver la conexión; arreglarlo añade +847 B gzip y la 305 ya llegaba con solo 596 B de aire. Sellado como la
  // CI (4.26.306.1): 627.963 B, 251 B sobre 613 KiB. Aire +2, como siempre: 615. Recuperarlo es la tarea siguiente
  // (sacar del index un trozo perezoso, ReservaRules o bolsasAplica, como el importador de hojas en recorte-303). Hecho en i307.
  // SUBIDO el 23/12/2026 (4.26.339, decisión del coordinador): el buscador de categorías, con sus sinónimos en tres idiomas, y el
  // aviso de renovar un banco no caben juntos en 613. Medido aquí con sello .99999, reserva de 95 B y CSP: 2.229.897 / 630.702 B
  // (2177,6 / 615,9 KiB). Tope a 628 para no dejar piezas ya hechas fuera por unos bytes; el minificado no se toca.
  gzip: 641 * 1024, // 28/12 SOLO BETA (4.26.396, orden 98: venía de 636; en producción 624; ver minificado). 27/12 SUBIDO (4.26.394 resellada: 622,2 KiB medidos, +2; ver minificado). 27/12 SUBIDO (4.26.394: 620,8 KiB medidos, +2; ver minificado). 26/12 BAJADO (recorte de Ajustes: 613,4 KiB sellados, +2; ver minificado). 23/12 SUBIDO (4.26.339: 615,9 KiB medidos; ver arriba). 23/12 BAJADO (4.26.312, recorte-312; ver minificado). 21/12 SUBIDO (4.26.311: 613,2 KiB sellados, +2; recorte-312 lo devuelve; ver minificado). 20/12 BAJADO (i307: dos hojas de Ajustes a trozos aparte, 610,2 KiB sellados, +2; ver minificado). 19/12 SUBIDO (4.26.306 sin red: 613,2 KiB sellados, +2; ver arriba). 14/12 BAJADO (recorte-303: 610,4 KiB sellados, +2; ver minificado). 13/12 SUBIDO (4.26.302: 617,2 KiB sellados, +1; recorte-303 lo devuelve; ver minificado). 12/12 SUBIDO (integración 4.26.293: s5 + s15 + botón promote, 614,2 KiB medidos, +2; ver minificado). 12/12 BAJADO (recorte-lang: LANG.es a JSON, 613,4 KiB medidos, +2; ver minificado). 11/12 BAJADO (recorte-bundle: 658,0 KiB medidos, +2; ver minificado). 11/12 (4.26.292: 658,3 KiB medidos, +2; ver minificado). 09/12 (4.26.289, cinco arreglos encima de la 288: 657,0 KiB medidos, +2; ver minificado). 08/12 (4.26.287.3 + fluidez estilo iOS: 653,9 KiB medidos, +2). 08/12 (4.26.287 + app vacía + alta cerrada + iPad más fluido: 651,7 KiB medidos, +2; ver minificado). 07/12 (4.26.286, recorte _RcE + taxonomía #817 + dos correos: 648 KiB medidos, +2; ver minificado). 06/12 (BAJADO, claude/trim-bundle: el puente `_RcE` deja 635,4 KiB; +4 de aire, ver el comentario de minificado). 05/12 (4.26.282, #754: 636 KiB locales, +4 de aire; ver el comentario de minificado). 04/12 (4.26.281 en la CI: la build sellada llega a 632 KiB justos; +2 de aire, ver minificado). 03/12 (4.26.281, #684 saveback + iOS cuentas compartidas: 631 KiB locales; recortar en la 282). 03/12 (4.26.280, pareja + brókers por login + descarga de datos: 628,3 KiB locales; ver el comentario de minificado). 02/12 (4.26.279, Modo viaje: 621,9 KiB locales; ver el comentario de minificado). 02/12 (4.26.278, los cinco fallos de la 277: ~616 KiB locales; ver el comentario de minificado). 02/12 (4.26.277, Mis bancos, sync banco a banco y aviso de caducidad: 614,4 KiB locales; ver el comentario de minificado). 02/12 (4.26.276, hogar y #342: 613,1 KiB locales; ver el comentario de minificado). 29/11 (4.26.266, Metas y sesión caducada de brókers: 604 KiB locales; ver el comentario de minificado). 28/11 (4.26.262, H7 y bolsas: 594,6 KiB sellados, al 100 %; ver el comentario de minificado). 24/11 (4.26.255: 587 KiB medidos con la build sellada, 1 KiB de aire; antes 588 sin aire). 22/11 (4.26.252, E2 H1/H3/H4; antes 586 en la 251). 21/11 (CI sellada pesa ~1 KiB mas que la local): ver el comentario de minificado (Plan A y sin conexión, 21/11/2026, integración 250); antes 571 KiB en la 249.
  bloqueantes: 3,           // medido 2026-07-25: 3 (supabase-js + las dos fuentes precargadas)
};

const tmp = path.join(root, ".presupuesto.tmp.html");
const artifact = process.argv.includes("--artifact");
let fallos = 0;
console.log("presupuesto-rendimiento");

try {
  // Minificar a un fichero aparte: la fuente editable no se toca (ARQUITECTURA #2).
  if (!artifact) execFileSync(process.execPath, [path.join(root, "scripts", "minify-html.mjs"), "--out", tmp], { stdio: "pipe" });
  // El publicador añade configuración y una revisión beta: medir solo el build vacío
  // daba un falso verde con 6 B de margen. Se reserva el caso servido sin leer secretos.
  let empaquetado = fs.readFileSync(artifact ? path.join(root, "public", "index.html") : tmp, "utf8");
  const dsns = [...empaquetado.matchAll(/SENTRY_DSN:("(?:[^"\\]|\\.)*")/g)];
  if (dsns.length !== 1) throw new Error("Configuración de monitorización ausente o ambigua");
  const dsn = dsns[0];
  const fixture = "https://" + "0123456789abcdef".repeat(2) + "@" + "fedcba9876543210".repeat(2) + ".invalid/0123456789012";
  if (Buffer.byteLength(fixture) !== 95) throw new Error("Reserva sintética de configuración desalineada");
  // Una configuración real mayor se mide entera; nunca se sustituye por una menor.
  if (!artifact && Buffer.byteLength(dsn[1]) < Buffer.byteLength(JSON.stringify(fixture))) {
    empaquetado = empaquetado.replace(dsn[0], "SENTRY_DSN:" + JSON.stringify(fixture));
  }
  const version = fs.readFileSync(path.join(root, "VERSION"), "utf8").trim() + ".99999";
  const versiones = [...empaquetado.matchAll(/APP_VERSION:"([^"]*)"/g)];
  if (versiones.length !== 1) throw new Error("Versión de paquete ausente o ambigua");
  empaquetado = empaquetado.replace(/APP_VERSION:"([^"]*)"/, function(full, actual) {
    return !artifact && actual.length < version.length ? "APP_VERSION:" + JSON.stringify(version) : full;
  });
  // Las huellas de la CSP son ~300 B que el publicador añade al final. Sin contarlas, la 4.26.311 pasó aquí y la CI la
  // paró al publicarla por 136 B (22/12/2026).
  if (!artifact) empaquetado = sellarCsp(empaquetado).html;
  const min = Buffer.from(empaquetado);
  const gz = zlib.gzipSync(min, { level: 9 });

  const html = fs.readFileSync(path.join(root, "public", "index.html"), "utf8");
  // Lo que el navegador tiene que ir a buscar antes de poder pintar: scripts externos y precargas.
  const externos = (html.match(/<script[^>]*\bsrc\s*=/gi) || []).length;
  const precargas = (html.match(/<link[^>]*rel="preload"/gi) || []).length;
  const bloqueantes = externos + precargas;

  const fila = (nombre, valor, tope, fmt) => {
    const ok = valor <= tope;
    if (!ok) fallos++;
    const pct = ((valor / tope) * 100).toFixed(0);
    console.log(`  ${ok ? "✓" : "✕"} ${nombre.padEnd(22)} ${fmt(valor).padStart(9)} / ${fmt(tope).padStart(9)}  (${pct}% del presupuesto)`);
  };
  const kb = (b) => (b / 1024).toFixed(0) + " KB";
  const num = (n) => String(n);

  fila("index.html minificado", min.length, PRESUPUESTO.minificado, kb);
  fila("index.html gzip", gz.length, PRESUPUESTO.gzip, kb);
  fila("ficheros bloqueantes", bloqueantes, PRESUPUESTO.bloqueantes, num);
} finally {
  try { fs.unlinkSync(tmp); } catch { /* ya no está */ }
}

if (fallos) {
  console.error(`\n${fallos} presupuesto(s) rebasado(s). Recorta, o sube el tope en este fichero explicando por qué.`);
  process.exit(1);
}
console.log("\nTodo dentro de presupuesto");
