// Carga el motor nuevo de categorías y su catálogo (misma fuente que la app), antes de clasificar.
import "../_shared/categorias_catalogo.js";
import "../_shared/categorias_motor.js";
// ============================================================
// Edge Function: ingest
// Recibe las notificaciones de Trade Republic (lector nativo de la app Android,
// antes MacroDroid), las CLASIFICA, parsea, categoriza e inserta en `expenses`.
//
// Clasificación (bug Bizum 2026-07-05: un bizum RECIBIDO entraba como gasto):
//   - gasto         → compra con tarjeta (comportamiento clásico)
//   - ingreso       → bizum RECIBIDO: importe NEGATIVO + cat "ingreso" (resta del mes)
//   - gasto_nocard  → bizum ENVIADO: gasto con no_card=true (sale del saldo,
//                     pero NO alimenta el round-up: TR solo redondea tarjeta)
//   - inversion     → Round up / Saveback ya invertidos (16/11/2026) y plan de inversión
//                     ejecutado (#684, 04/12/2026): cat "inversion",
//                     comercio y ob_name fijos; la app elige a qué posición suma
//   - ignorado      → ruido de TR: intereses, dividendos, órdenes, planes aún
//                     no ejecutados, depósitos propios (ya modelados
//                     con `inject`), transferencias no-bizum, avisos de seguridad…
//
// Además devuelve `alert` (presupuesto superado / 80% / gasto tocho) calculada
// server-side, para que el lector nativo pueda enseñar una notificación real
// aunque la app esté cerrada.
//
// Sin sesión de usuario (verify_jwt = false): el lector nativo no tiene login de Supabase.
// Cada persona entra con su propia clave (migración 0008_ingest_tokens): la app la crea en
// Ajustes → Notificaciones, el lector la manda en la cabecera x-ingest-token (o en ?token=…) y
// `ingest_tokens` dice de quién es. Escritura con service role (RLS no aplica al insert).
//
// No necesita secretos propios: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los inyecta Supabase.
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.110.0";
import {
  cabeceraWallet, categorizar, clasificarConMotivo, extraerComercio, extraerConcepto, extraerImporte, extraerPersona,
  limpiarTexto, NOMBRE_RECOMPENSA, nombreInversionTR, parseFecha, planTR, importePlanTR, fondoMI, NOMBRE_COMPRA_FONDO, type Fuente, type Tipo,
} from "../_shared/ingest_logic.ts";
import { aEuros, parseWallet } from "../_shared/wallet.ts";
import { claveEvento, esGemeloIngest, tieneGemeloAnterior, ordinalIngest, fechaEventoOrdinal, sourceIngestOrdinal, ordinalEvento } from "../_shared/ingest_identity.ts";
import { bucketKey, callerIp, rateLimit } from "../_shared/ratelimit.ts";
import { duenoDeIngest } from "../_shared/datos.ts";
import { bancosDeGastoDiario, cuentaParaPresupuesto, filasComoLaApp, inicioDeMesMs, statsDelMes } from "../_shared/presupuesto.ts";
import { alertaDePresupuesto, readWidgetRows, type WidgetDiag, snapshotConMotivo, widgetSnapshot, widgetStart, sinBloquear } from "./widget.ts";
// Topes de entrada (SEC-01, 14/9): en _shared.
import {
  INGEST_MAX_BODY, INGEST_TOPE_DIA, INGEST_MAX_COMERCIO, INGEST_MAX_NOTA, INGEST_MAX_TEXTO, INGEST_IMPORTE_LIMITE, cuerpoIngest, leerCuerpoIngest, recortar,
} from "../_shared/entrada.ts";
import { falloCerrado } from "../_shared/cors.ts";

// Sigue siendo un 500: Android lo reintenta y el gasto no se pierde. Lo que cambia es que el log de
// la función no recibe el mensaje de la excepción, que puede citar la notificación (s19).
Deno.serve(async (req) => {
  try { return await atender(req); } catch (e) {
    console.error(falloCerrado("ingest", e));
    return json({ ok: false, error: "error" }, 500);
  }
});

async function atender(req: Request): Promise<Response> {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });

  // Cliente service role (salta RLS): lo usamos para resolver el token → usuario y para escribir.
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // 1) Autenticación (migración 0008): cada persona manda su propia clave, se busca en
  //    `ingest_tokens` y el gasto se apunta en SU cuenta. Es la única forma de entrar.
  const url = new URL(req.url);
  const token = url.searchParams.get("token") || req.headers.get("x-ingest-token") || "";
  if (!token) { logDescarte("sin token"); return json({ ok: false, error: "sin token" }, 403); }

  /* FRENO ANTES DE MIRAR EL TOKEN (2026-07-25). Esta función no pide sesión: su única
     credencial es este token, y sin freno se puede probar uno detrás de otro a la velocidad de
     la red. Se cuenta por IP —no por token— justo por eso: contar por token no frena a quien
     va probando tokens distintos, que es el ataque que importa.
     60 por minuto es holgadísimo para lo que hace de verdad (una notificación de Trade Republic
     cada vez que compras algo) y ridículo para fuerza bruta. Ver 0019_rate_limit.sql. */
  const ipBucket = await bucketKey("ingest-ip", callerIp(req));
  const gate = await rateLimit(supabase, ipBucket, 60, 60);
  if (!gate.ok) { logDescarte("demasiadas peticiones"); return json({ ok: false, error: "demasiadas peticiones" }, 429); }

  const { data: tok, error: tokError } = await supabase
    .from("ingest_tokens").select("user_id").eq("token", token).maybeSingle();
  // No poder leer la clave no es una clave mala. Android tira la compra con un 403 y la reintenta con
  // un 503: con el 403 un tropiezo de la base costaba un gasto (22/12/2026).
  if (tokError) { logDescarte("clave sin comprobar"); return json({ ok: false, error: "datos_no_disponibles" }, 503); }
  let userId: string | null = tok?.user_id || null;
  if (!userId) {
    // NO se apunta ni un trozo del token: es una credencial, y un log de diagnóstico no es sitio
    // para guardar credenciales ni a medias. Con la longitud basta para distinguir «token
    // truncado» de «token de otro proyecto» (2026-07-24).
    logDescarte("token inválido", { tokenLength: token.length });
    return json({ ok: false, error: "token inválido" }, 403);
  }
  /* TOPE AL DÍA POR PERSONA (#826 fila 14, 10/12). Con las altas abiertas, un token válido es de
     cualquiera, y el freno por IP de arriba no para a quien reparte golpes entre muchas IPs ni a un
     lector desbocado que reenvía en bucle: cada POST es una escritura en `expenses` y lectura del
     estado. 300 al día es diez veces el día más cargado de compras reales; quien llega ahí no está
     apuntando gastos. Se cuenta por la persona del token (antes de pasar al titular de la cartera
     compartida) para que dos miembros no se coman el cupo uno al otro. Respuesta 429 con motivo
     propio, distinto del freno por IP, para que el log diga cuál saltó. */
  const diario = await rateLimit(supabase, "ingest-user-day:" + userId, INGEST_TOPE_DIA, 86400);
  if (!diario.ok) { logDescarte("tope diario", { user: colaId(userId) }); return json({ ok: false, error: "tope diario" }, 429); }
  // El token es de la persona, pero el gasto va a la cartera que ve: si es miembro de una
  // compartida, la del titular (docs/ios/CARTERA-COMPARTIDA.md §5). Sin la migración, la suya.
  // Si no se puede saber ni tras reintentar (BD caída), NO se apunta en la suya: 503. Android lo
  // reintenta; el Atajo de iPhone no, así que ese gasto se pierde (docs/ios/ATAJOS.md, «Límites»).
  const dueno = await duenoDeIngest(supabase, userId);
  if (!dueno) return json({ ok: false, error: "datos_no_disponibles" }, 503);
  userId = dueno;

  // 2) Parseo del cuerpo (JSON o form-urlencoded, compat MacroDroid)
  //    TOPE (SEC-01, 14/9): una notificación son unos cientos de caracteres. Sin tope, quien tenga un
  //    token podía mandar megas; se corta ANTES de leer el cuerpo si lo anuncia, y después si no.
  const anunciado = Number(req.headers.get("content-length") || 0);
  if (anunciado > INGEST_MAX_BODY) { logDescarte("cuerpo demasiado grande", { user: colaId(userId) }); return json({ ok: false, error: "cuerpo demasiado grande" }, 413); }
  const raw = await leerCuerpoIngest(req);
  if (raw === null || raw.length > INGEST_MAX_BODY) { logDescarte("cuerpo demasiado grande", { user: colaId(userId) }); return json({ ok: false, error: "cuerpo demasiado grande" }, 413); }
  // 400 y no 500: Android descarta un 4xx y reintenta un 5xx, y este cuerpo no va a mejorar solo.
  const rechaza = (motivo: string) => {
    logDescarte(motivo, { user: colaId(userId) });
    return logIngestSkip(supabase, userId, motivo, "desconocida", 0, 0).then(() => json({ ok: false, error: "cuerpo inválido" }, 400));
  };
  const data = cuerpoIngest(raw);
  if (!data) return rechaza("cuerpo inválido");

  const texto = recortar(data.texto || data.notiText || "", INGEST_MAX_TEXTO);
  const tituloCrudo: unknown = data.titulo || data.notiTitle || "";
  // En Wallet el título es el comercio: si llega como objeto, el gasto entra sin nombre, no se pierde.
  const titulo = recortar(tituloCrudo, INGEST_MAX_TEXTO) || (typeof tituloCrudo === "object" ? "Desconocido" : "");
  const triggertime = recortar(data.fecha || data.triggertime || "", 40);

  /* DE QUÉ APP VENÍA (2026-08-06). El lector nativo lo manda desde la 4.16.0; sin el campo se
     asume Trade Republic, que es lo único que había antes — así una APK vieja sigue funcionando
     exactamente igual y no hay que actualizar para que nada se rompa. */
  const fuente: Fuente = data.fuente === "wallet" ? "wallet" : data.fuente === "myinvestor" ? "myinvestor" : "tr";

  /* RASTRO DE LO QUE SE DESCARTA (14/9). Conserva el motivo y la forma, no la notificación: texto,
     comercio e importe ya son datos financieros aunque el panel sea solo-admin. */
  const skip = (motivo: string, extra: Record<string, unknown> = {}) => {
    logDescarte(motivo, { fuente, user: colaId(userId), textLength: texto.length, titleLength: titulo.length });
    return logIngestSkip(supabase, userId, motivo, fuente, texto.length, titulo.length).then(() => json({ ok: true, skipped: true, ...extra }));
  };

  /* ACK EXACTO (17/9). Un timeout puede ocurrir DESPUÉS del INSERT y antes de que el móvil reciba
     la respuesta. Reintentar entonces no es otro gasto: es el mismo evento esperando acuse. La
     huella no contiene texto ni dinero, y el índice único cierra también la carrera entre dos POST.
     Una APK anterior no manda `evento`: conserva temporalmente la red legacy de abajo. */
  // Fase 1: nunca emitir la marca nueva hasta que el lector esté en todos los móviles.
  const nativeTwins = Deno.env.get("INGEST_NATIVE_TWINS") === "1";
  let eventKey = claveEvento(recortar(data.evento, 200), fuente, texto);
  let pendingNative: Record<string, any> | null = null;
  if (eventKey) {
    const { data: ack, error: ackError } = await supabase.from("expenses")
      .select("id,fecha,importe,comercio,source").eq("user_id", userId).eq("ingest_event_id", eventKey).limit(1);
    if (!ackError && ack && ack.length) {
      if (String(ack[0].source).includes("#dup")) pendingNative = ack[0];
      else return skip("dup: mismo evento nativo", { dup: true, ack: ack[0].id });
    }
    // Despliegue compatible: si la migración aún no ha llegado, sigue con el camino antiguo.
    if (ackError && /ingest_event_id|column/i.test(String(ackError.message || ""))) eventKey = null;
    else if (ackError) return json({ ok: false, error: "no se pudo comprobar el evento nativo" }, 503);
  }

  const { tipo, motivo } = clasificarConMotivo(texto, titulo, fuente);
  if (tipo === "ignorado") return skip(motivo || "ignorado", { tipo });

  const fechaOriginal = parseFecha(triggertime);
  let fecha = fechaOriginal;
  let importe = 0;
  let comercio: string;
  let cat: string;
  let noCard = false;
  let obName: string | null = null;           // solo Round up / Saveback: su nombre fijo
  let importeOrig: number | null = null;      // lo que marcaba el precio, si no fue en euros
  let divisaOrig: string | null = null;

  let ovLeido = false, ovEstado: unknown = undefined;   // catOverrides, si ya se leyó el estado (Wallet en otra divisa)
  if (fuente === "wallet") {
    /* WALLET VA AL REVÉS QUE TR: el comercio en el TÍTULO y el importe en el TEXTO. Y puede venir
       en otra moneda, que es justo el caso del crucero pagando con Revolut. */
    const pago = parseWallet(titulo, texto, limpiarTexto);
    if (!pago) return skip("wallet: sin importe reconocible", { tipo: "ignorado", error: "wallet: sin importe reconocible" });
    let eur: number | null = pago.divisa === "EUR" ? +pago.importe.toFixed(2) : null;
    if (pago.divisa !== "EUR") {
      const { data: stFx } = await supabase.from("app_state").select("data").eq("user_id", userId).maybeSingle();
      ovLeido = true; ovEstado = stFx?.data?.catOverrides;
      eur = aEuros(pago.importe, pago.divisa, stFx?.data);
      if (eur === null) {
        /* SIN TIPO NO SE GUARDA — misma regla que el botón de apuntar. Convertir «a lo que sea»
           metería 1.520 € por 1.520 ₺ y no lo cazaría ningún test: se descubre semanas después
           mirando un histórico que ya no se puede reconstruir. Pero callarse tampoco vale, que es
           como se perdió el gasto de Splau: queda el rastro en el panel para poder apuntarlo a
           mano. */
        await logIngestError(supabase, userId,
          "sin tipo de cambio para " + pago.divisa + ": el gasto NO se ha apuntado",
          { currency: pago.divisa });
        logDescarte("sin tipo de cambio", { fuente, user: colaId(userId), currency: /^[A-Z]{3}$/.test(pago.divisa) ? pago.divisa : "?" });
        return json({ ok: true, tipo: "ignorado", skipped: true, error: "sin tipo para " + pago.divisa });
      }
      importeOrig = pago.importe;
      divisaOrig = pago.divisa;
    }
    importe = eur;
    // Cabecera de título y comercio en el texto (lo deja pasar `clasificarConMotivo`): el nombre
    // es el del texto, nunca «Pago confirmado» (i305-ingest, 18/12/2026).
    comercio = cabeceraWallet(titulo) ? extraerComercio(texto, "") : pago.comercio;
    cat = categorizar(comercio);
  } else {
    // Camino de Trade Republic, el de siempre: la frase lo lleva todo y el importe sale del texto.
    // El plan de TR (#684c) va en euros enteros y a veces solo en el título: su propio lector.
    const bruto = tipo === "inversion" && planTR(texto, titulo) ? importePlanTR(texto, titulo) : extraerImporte(texto);
    if (!(bruto > 0)) return skip("sin importe", { tipo: "ignorado", error: "sin importe" });
    importe = bruto;
    if (tipo === "ingreso") {
      importe = -bruto;                                   // resta del gasto del mes
      const quien = extraerPersona(texto, "de");
      comercio = quien ? "Bizum de " + quien : "Bizum recibido";
      cat = "ingreso";
      noCard = true;
    } else if (tipo === "gasto_nocard") {
      const quien = extraerPersona(texto, "a");
      comercio = quien ? "Bizum a " + quien : "Bizum enviado";
      cat = "otros";
      noCard = true;                                      // no alimenta el round-up
    } else if (tipo === "inversion") {
      // Positivo, como la salida del efectivo hacia el fondo. Si cuenta o no en el saldo lo decide
      // la app por su nombre (el Saveback no sale de tu efectivo: lo pone TR).
      // MyInvestor (#754): el fondo es el comercio y la marca fija dice que es su compra.
      comercio = fuente === "myinvestor" ? (fondoMI(texto, titulo) || NOMBRE_COMPRA_FONDO) : nombreInversionTR(texto, titulo);
      obName = fuente === "myinvestor" ? NOMBRE_COMPRA_FONDO : comercio;
      cat = "inversion";
      noCard = true;                                      // no es una compra: no se redondea
    } else {
      comercio = extraerComercio(texto, titulo);
      cat = categorizar(comercio);
    }
  }

  if (!(Math.abs(importe) < INGEST_IMPORTE_LIMITE)) return rechaza("importe fuera de rango");

  // CONCEPTO (2026-07-24): el mensaje del bizum / la descripción que venía en la noti. Se guarda
  // aparte del título para que el histórico se explique solo y no haya que abrir la app del banco.
  const nota = recortar(extraerConcepto(texto, titulo), INGEST_MAX_NOTA);
  // Antes de la ventana anti-duplicado: el dedup por comercio compara con lo que se guarda.
  comercio = recortar(comercio, INGEST_MAX_COMERCIO);
  /* SOLO CONFIRMA UNO YA APUNTADO (i305-ingest, 18/12/2026). Una cabecera de Wallet con el comercio
     en el texto cuenta si es el único aviso del pago; si ya hay una fila con ese comercio e importe
     a menos de 2 h, es la confirmación de esa compra y no se repite. Solo para la cabecera: dos
     avisos normales iguales por la misma puerta siguen siendo dos cafés. */
  if (fuente === "wallet" && cabeceraWallet(titulo)) {
    const t1 = new Date(fecha).getTime();
    const { data: yaEsta } = await supabase.from("expenses").select("id").eq("user_id", userId).eq("comercio", comercio)
      .gte("importe", importe - 0.02).lte("importe", importe + 0.02)
      .gte("fecha", new Date(t1 - 2 * 60 * 60 * 1000).toISOString())
      .lte("fecha", new Date(t1 + 2 * 60 * 60 * 1000).toISOString()).limit(1);
    if (yaEsta && yaEsta.length) return skip("wallet: confirma un pago ya apuntado", { tipo, dup: true, ack: yaEsta[0].id });
  }

  // 3) Inserción (service role → salta RLS).
  // Dos compras reales iguales notificadas por la MISMA puerta se conservan. Si TR y Wallet
  // describen el mismo pago de la tarjeta TR, la segunda notificación se descarta en silencio:
  // no es una duda financiera ni debe crear una segunda fila para que el usuario la resuelva.
  const t0 = new Date(fecha).getTime();
  const fuentesIngest = ["macrodroid", "wallet", "ob:trade_republic#dup", "ob:wallet#dup"];
  let possibleDup = false;
  if (fuente === "myinvestor") {
    /* MyInvestor (#754) no es otra puerta del mismo pago de TR: un cargo de TR del mismo importe no es
       su gemelo. Su repetido lo corta el evento (ACK de arriba) y su cargo del banco lo empareja la app. */
  } else if (eventKey) {
    let nearQuery = supabase.from("expenses").select("id,fecha,importe,ingest_event_id,source").eq("user_id", userId);
    if (!nativeTwins) nearQuery = nearQuery.in("source", fuentesIngest);
    const { data: cercanos } = await nearQuery
      .gte("importe", importe - 0.02).lte("importe", importe + 0.02)
      .gte("fecha", new Date(t0 - 2 * 60 * 60 * 1000 - (nativeTwins ? 1010 : 0)).toISOString())
      .lte("fecha", new Date(t0 + 2 * 60 * 60 * 1000 + (nativeTwins ? 1010 : 0)).toISOString());
    const gemelo = (cercanos || []).find((r) => esGemeloIngest(
      { fecha: fechaOriginal, importe, ingest_event_id: eventKey }, r,
    ));
    if (gemelo && !pendingNative) {
      // El ACK retira el aviso de la cola del APK. Dos puertas aún pendientes no pueden
      // confirmarse una a otra mientras ambas filas siguen fuera de las cifras.
      if (!gemelo.source || String(gemelo.source).includes("#dup"))
        return json({ ok: false, deferred: true, error: "gemelo nativo aún pendiente" }, 503);
      return skip("dup: mismo pago avisado por TR y Wallet", { tipo, dup: true, ack: gemelo.id });
    }
  } else {
    /* Una APK antigua no aporta identidad suficiente para borrar por parecido. Conservamos la
       segunda señal fuera de las cifras y respondemos skipped para que no confirme dos veces;
       el usuario puede revisarla después sin haber perdido una compra real. */
    const { data: dupRows } = await supabase.from("expenses").select("fecha")
      .eq("user_id", userId)
      .in("source", fuentesIngest)
      .gte("importe", importe - 0.02).lte("importe", importe + 0.02)
      .gte("fecha", new Date(t0 - 10 * 60 * 1000).toISOString())
      .lte("fecha", new Date(t0 + 10 * 60 * 1000).toISOString()).limit(1);
    possibleDup = !!(dupRows && dupRows.length);
    const dia = String(fecha).slice(0, 10);
    const { data: dupDia } = await supabase.from("expenses").select("fecha")
      .eq("user_id", userId).eq("comercio", comercio)
      .in("source", fuentesIngest)
      .gte("importe", importe - 0.02).lte("importe", importe + 0.02)
      .gte("fecha", dia + "T00:00:00.000Z").lte("fecha", dia + "T23:59:59.999Z").limit(1);
    possibleDup = possibleDup || !!(dupDia && dupDia.length);
  }

  // La huella COMPLETA sigue siendo la identidad. Su proyección de 1..1000 solo propone
  // unos milisegundos próximos; el UNIQUE histórico y el probe arbitran cualquier colisión.
  let ordinal = 1;
  if (pendingNative) {
    if (Number(pendingNative.importe) !== importe || pendingNative.comercio !== comercio)
      return json({ ok: false, error: "evento pendiente con contenido distinto" }, 503);
    ordinal = ordinalIngest(pendingNative.source);
    fecha = String(pendingNative.fecha);
  } else if (eventKey && nativeTwins) {
    ordinal = await ordinalEvento(eventKey);
    const assigned = fechaEventoOrdinal(fechaOriginal, ordinal);
    if (!assigned) return json({ ok: false, error: "sin ranura en el día del pago" }, 503);
    fecha = assigned;
  }
  // MyInvestor (#754) lleva su propia marca: la app lee de ella el banco (`expenseBankOf`), no TR.
  const nativeSource = (pending: boolean) => fuente === "myinvestor" ? "myinvestor" : sourceIngestOrdinal(ordinal, pending, nativeTwins ? eventKey : null, fechaOriginal);

  /* La compra entra PENDIENTE y se libera después del INSERT. Es lo que cierra la carrera real
     Consum/Wallet + TR del 23/9: las dos peticiones consultaron antes de que la otra fila existiese.
     Si se descubre el gemelo después, se borra solo la fila recién creada; el primer gasto queda. */
  /* Lo que el usuario enseñó manda también en el aviso del móvil (cuarta tanda, 28/12/2026): si no,
     el servidor guardaba la categoría del motor y la app la enseñaba aunque él hubiera enseñado otra. */
  /* Solo se lee catOverrides, y se reutiliza la lectura de Wallet si ya la hubo. El cajero (traspaso) no cambia. */
  let filaMarcaOtros = false;
  if (tipo === "gasto" && fuente !== "myinvestor" && cat !== "traspaso") {
    try {
      if (!ovLeido) {
        const { data: stOv } = await supabase.from("app_state").select("ov:data->catOverrides").eq("user_id", userId).maybeSingle();
        ovEstado = (stOv as { ov?: unknown } | null)?.ov;
      }
      const ens = (globalThis as unknown as { FuvyLoEnsenado?: (ov: unknown, m: string) => string | null }).FuvyLoEnsenado;
      const aprendida = ens ? ens(ovEstado, comercio) : null;
      if (aprendida) cat = aprendida;
      /* «otros» guardado se releería por palabra clave. La marca ob_name = comercio, solo en esta fila
         nueva, le dice a la app que ese «otros» es el enseñado; lo ya guardado no lleva marca. */
      if (aprendida === "otros" && !obName) filaMarcaOtros = true;
    } catch (_) { /* sin estado: se queda lo clasificado */ }
  }
  const necesitaPuertaCarrera = tipo === "gasto";
  const fila: Record<string, unknown> = {
    user_id: userId, fecha, importe, comercio, cat,
    /* `#dup` es aquí una puerta TRANSITORIA: incluso un cliente anterior deja la fila fuera de
       las cifras mientras cerramos la carrera posterior al INSERT. En el camino normal se libera
       a `macrodroid` o se retira antes de responder; no se convierte en una decisión del usuario. */
    source: fuente === "myinvestor" ? "myinvestor" : eventKey ? nativeSource(necesitaPuertaCarrera)
      : necesitaPuertaCarrera || possibleDup ? "ob:trade_republic#dup" : "macrodroid",
    no_card: noCard, nota: nota || null,
  };
  if (eventKey) fila.ingest_event_id = eventKey;
  if (obName) fila.ob_name = obName;
  else if (filaMarcaOtros) fila.ob_name = comercio;
  // Solo cuando hubo divisa de verdad: así una noti normal en euros escribe EXACTAMENTE las mismas
  // columnas que antes y no depende de que la migración 0020 esté aplicada.
  if (divisaOrig) { fila.importe_orig = importeOrig; fila.divisa = divisaOrig; }
  const guardar = () => supabase
    .from("expenses")
    .upsert(fila, { onConflict: "user_id,fecha,importe,comercio", ignoreDuplicates: true })
    .select("id");
  let inserted: { id: string }[] | null = pendingNative ? [{ id: String(pendingNative.id) }] : null;
  let error: any = null;
  if (!pendingNative) for (let attempt = 0; attempt < 8; attempt++) {
    ({ data: inserted, error } = await guardar());
    if (error && divisaOrig && /importe_orig|divisa/i.test(String(error.message || ""))) {
      await logIngestError(supabase, userId, "faltan las columnas de divisa (migración 0020): apuntado solo en euros", { currency: divisaOrig });
      delete fila.importe_orig; delete fila.divisa;
      ({ data: inserted, error } = await guardar());
    }
    if (!eventKey || (inserted && inserted.length) || (error && String(error.code || "") !== "23505")) break;
    // Una carrera del MISMO evento solo puede confirmar SU fila, nunca la de otro pago parecido.
    const { data: ack, error: ackError } = await supabase.from("expenses").select("id,source")
      .eq("user_id", userId).eq("ingest_event_id", eventKey).limit(1);
    if (ackError) return json({ ok: false, error: "acuse nativo no comprobado" }, 503);
    if (ack && ack.length) {
      if (String(ack[0].source).includes("#dup"))
        return json({ ok: false, deferred: true, ack: ack[0].id, error: "evento aún pendiente" }, 503);
      return skip("dup: carrera del mismo evento nativo", { tipo, dup: true, ack: ack[0].id });
    }
    const { data: occupied, error: occupiedError } = await supabase.from("expenses")
      .select("id,ingest_event_id").eq("user_id", userId).eq("fecha", fecha)
      .eq("importe", importe).eq("comercio", comercio).limit(1);
    // Una fila manual/legacy no prueba otro evento nativo: no inventar una compra adicional ni
    // confirmar con su ACK. El 503 conserva el aviso en la cola del APK hasta poder resolverlo.
    if (occupiedError || !occupied?.length || !occupied[0].ingest_event_id)
      return json({ ok: false, error: "colisión sin identidad nativa comprobada" }, 503);
    // OFF conserva el conflicto normal legacy, pero una incertidumbre sigue fallando cerrada.
    if (!nativeTwins) {
      if (error) return json({ ok: false, error: "conflicto nativo sin acuse comprobado" }, 503);
      break;
    }
    // Otro evento ocupó la fecha entre SELECT e INSERT. El índice viejo sigue arbitrando;
    // probar la siguiente ranura no cambia ni el importe ni el comercio ni el período.
    ordinal++;
    const assigned = fechaEventoOrdinal(fechaOriginal, ordinal);
    if (!assigned || attempt === 7) return json({ ok: false, error: "sin ranura nativa confirmada" }, 503);
    fecha = assigned; fila.fecha = fecha;
    fila.source = nativeSource(necesitaPuertaCarrera);
  }
  if (error) {
    await logIngestError(supabase, userId, "no se pudo guardar el gasto",
      { code: String(error.code || "unknown"), source: fuente });
    // PostgREST puede repetir el valor rechazado en su mensaje: fuera solo sale uno cerrado.
    return json({ ok: false, error: "no se pudo guardar el gasto" }, 500);
  }
  // `ignoreDuplicates` no es un INSERT: antes se respondía éxito y Android confirmaba otro gasto.
  if (!inserted || !inserted.length) return skip("dup: conflicto exacto sin nueva fila", { tipo, dup: true });
  const ackId = inserted[0].id;

  if (necesitaPuertaCarrera) {
    const ventana = eventKey ? 2 * 60 * 60 * 1000 + (nativeTwins ? 1010 : 0) : 10 * 60 * 1000;
    const columnas = eventKey
      ? "id,fecha,importe,ingest_event_id,created_at,source"
      : "id,fecha,importe,created_at,source";
    let raceQuery = supabase.from("expenses").select(columnas).eq("user_id", userId);
    if (!eventKey || !nativeTwins) raceQuery = raceQuery.in("source", fuentesIngest);
    const { data: trasInsert, error: raceError } = await raceQuery
      .gte("importe", importe - 0.02).lte("importe", importe + 0.02)
      .gte("fecha", new Date(t0 - ventana).toISOString())
      .lte("fecha", new Date(t0 + ventana).toISOString());
    const actual = (trasInsert || []).find((r) => String(r.id) === String(ackId));
    if (raceError || !actual) {
      await logIngestError(supabase, userId,
        "no se pudo cerrar la comprobación anti-duplicado: queda pendiente y fuera de las cifras",
        { code: "race_check", source: fuente });
      if (eventKey) return json({ ok: false, deferred: true, ack: ackId, error: "comprobación pendiente" }, 503);
      return skip("anti-dup: comprobación pendiente", { tipo, deferred: true, ack: ackId });
    }
    /* #282 (bar «1801086», 4,50 €): `created_at` es la hora de INICIO de la transacción, no la de
       visibilidad. Wallet pudo liberarse antes de que TR existiera y TR, «anterior» por reloj, se
       liberaba también: dos filas. Un gemelo nativo YA LIBERADO ya cuenta el pago: el que llega
       después se retira, sea cual sea su reloj. Nunca deja el pago sin fila: solo se retira quien
       ve a la otra ya contando. */
    const gemeloLiberado = eventKey ? (trasInsert || []).find((r) => String(r.id) !== String(ackId)
      && esGemeloIngest(actual, r) && !!r.source && !String(r.source).includes("#dup")) : undefined;
    const gemeloAnterior=!!gemeloLiberado || tieneGemeloAnterior(actual, trasInsert || []);
    if (!eventKey && (possibleDup || gemeloAnterior)) {
      /* Sin identidad nativa no hay prueba bastante para borrar. El APK antiguo recibe skipped
         y no duplica la confirmación; la fila queda fuera del total y se puede resolver. */
      return skip("dup legacy: candidato conservado para revisar",
        { tipo, dup: true, possibleDup: true, ack: ackId });
    }
    if (gemeloAnterior) {
      const survivor = gemeloLiberado || (trasInsert || []).find((r) => tieneGemeloAnterior(actual, [r]));
      // La posterior espera: retirar su cola antes de que la anterior se libere puede dejar
      // el pago sin ninguna fila contable. La anterior sí puede reanudar su propia liberación.
      if (!survivor?.source || String(survivor.source).includes("#dup"))
        return json({ ok: false, deferred: true, error: "superviviente nativa aún pendiente" }, 503);
      const { data: removed, error: borrarError } = await supabase.from("expenses")
        .delete().eq("user_id", userId).eq("id", ackId).eq("source", String(actual.source)).select("id");
      if (borrarError || !removed?.length) {
        await logIngestError(supabase, userId,
          "se detectó el aviso duplicado pero no se pudo retirar: queda fuera de las cifras",
          { code: "dup_delete", source: fuente });
        if (eventKey) return json({ ok: false, deferred: true, ack: ackId, error: "retirada pendiente" }, 503);
        return skip("dup: retirada pendiente", { tipo, dup: true, deferred: true, ack: ackId });
      }
      return skip("dup: mismo pago avisado por TR y Wallet", { tipo, dup: true, ack: survivor.id });
    }
    const { error: liberarError } = await supabase.from("expenses")
      .update({ source: eventKey ? nativeSource(false) : "macrodroid" }).eq("user_id", userId).eq("id", ackId);
    if (liberarError) {
      await logIngestError(supabase, userId,
        "no se pudo confirmar el gasto: queda pendiente y fuera de las cifras",
        { code: "release", source: fuente });
      if (eventKey) return json({ ok: false, deferred: true, ack: ackId, error: "confirmación pendiente" }, 503);
      return skip("anti-dup: confirmación pendiente", { tipo, deferred: true, ack: ackId });
    }
    fila.source = eventKey ? nativeSource(false) : "macrodroid";
    /* #282: la otra pudo comprobar antes de que esta fila existiera y liberarse mientras esta la
       veía aún pendiente. Tras liberar se vuelve a mirar: de dos gemelas nativas ya liberadas se
       retira la posterior (el mismo orden para las dos peticiones), sea esta o la otra. La última
       en liberarse siempre ve a la otra, así que el pago no puede quedar contado dos veces. */
    if (eventKey) {
      const { data: trasLiberar } = await supabase.from("expenses").select(columnas).eq("user_id", userId)
        .gte("importe", importe - 0.02).lte("importe", importe + 0.02)
        .gte("fecha", new Date(t0 - ventana).toISOString())
        .lte("fecha", new Date(t0 + ventana).toISOString());
      const yo = (trasLiberar || []).find((r) => String(r.id) === String(ackId));
      const liberadas = yo ? (trasLiberar || []).filter((r) => String(r.id) !== String(ackId)
        && esGemeloIngest(yo, r) && !!r.source && !String(r.source).includes("#dup")) : [];
      for (const otra of liberadas) {
        const yoPosterior = tieneGemeloAnterior(yo, [otra]);
        const quitar = yoPosterior ? yo : otra;
        const { data: quitada } = await supabase.from("expenses").delete().eq("user_id", userId)
          .eq("id", String(quitar.id)).eq("source", String(quitar.source)).select("id");
        if (yoPosterior && quitada?.length) return skip("dup: mismo pago avisado por TR y Wallet", { tipo, dup: true, ack: otra.id });
      }
    }
  }

  // 4) Total del mes + alerta de presupuesto server-side (best-effort): el lector
  //    nativo lo usa para refrescar el WIDGET y lanzar la notificación aunque la
  //    app esté cerrada. Mismas reglas que la app (al_over > al_80 > al_big).
  let alert: Record<string, unknown> | null = null;
  let month: Record<string, number | string> | null = null;
  let widget: Record<string, number | string> | null = null;
  const widgetDiag: WidgetDiag = { motivo: "sin-estado" };
  // #754-6: el nombre que él puso a un comercio que llega como código (`merchantAlias`, ver
  // `comercioVisto` en 00-core.js). Solo para el texto de la noti; la fila sigue con el código.
  let comercioVisto = comercio;
  try {
    const { data: st } = await supabase.from("app_state").select("data").eq("user_id", userId).maybeSingle();
    const codigo = String(comercio || "").trim(), alias = st?.data?.merchantAlias;
    if (/^\d{4,}$/.test(codigo) && alias && typeof alias === "object" && Object.prototype.hasOwnProperty.call(alias, codigo)
      && typeof alias[codigo] === "string" && alias[codigo].trim()) comercioVisto = alias[codigo].trim();
    const now = new Date(fecha);
    // Misma ventana que la app (Europe/Madrid), no Date.UTC — B09-B 2026-09-07.
    const desdeMs = inicioDeMesMs(now);
    const desde = new Date(desdeMs).toISOString();
    const hastaMs = inicioDeMesMs(desdeMs + 35 * 864e5);
    // `cat` y `source` hacen falta para contar como cuenta la app: sin ellos esto sumaba TODO
    // —los recibos del banco de fijos y las inversiones— y el aviso salía por las nubes.
    // El orden corresponde al INICIO de la lectura: una consulta lenta puede acabar después
    // de otra más nueva aunque su snapshot sea anterior.
    const readAt = Date.now();
    let { data: rows, error: rowsError } = await supabase
      .from("expenses").select("id,importe,cat,source,fecha,comercio,ingest_event_id")
      .eq("user_id", userId).gte("fecha", desde).lt("fecha", new Date(hastaMs).toISOString());
    if (rowsError && /ingest_event_id|column/i.test(String(rowsError.message || ""))) {
      ({ data: rows, error: rowsError } = await supabase.from("expenses").select("id,importe,cat,source,fecha,comercio")
        .eq("user_id", userId).gte("fecha", desde).lt("fecha", new Date(hastaMs).toISOString()));
    }
    if (rowsError) throw rowsError;
    // La lectura absoluta puede responder después de otra más nueva. El nativo compara este
    // instante de lectura, no la llegada de la respuesta ni la fecha del movimiento.
    // Igual que la app al pintar Gastos: lápidas + una fila por día|importe|comercio.
    // Sin esto el widget suma gastos que él ya borró y notis gemelas (bug 907 vs 709, 2026-08-17).
    const visibles = filasComoLaApp(rows || [], st?.data?.deleted, st?.data?.obAbsorbedPending, userId, st?.data?.obAbsorbedConfirmed);
    // Las reservas futuras pertenecen a su mes, igual que los movimientos: no reducen éste.
    const monthData = { ...st?.data, reservaLog: (st?.data?.reservaLog || [])
      .filter((x: { date?: string | number } | null) => new Date(x?.date ?? NaN).getTime() < hastaMs) };
    const stats = statsDelMes(visibles, monthData, desdeMs);
    // Si la app envía un snapshot mientras esta respuesta sigue en vuelo, el nativo necesita
    // la contribución de ESTA fila, no un absoluto que quizá preceda a ese snapshot.
    const sinEsta = statsDelMes(visibles.filter((r) => String(r.id) !== String(ackId)), monthData, desdeMs);
    const budget = stats.budget;
    const after = stats.against;
    // Y si el gasto recién apuntado NO cuenta para el presupuesto —banco de recibos, inversión,
    // traspaso— la cifra no se ha movido: avisar sería avisar por algo que él no ve subir.
    const mueveElPresupuesto = cuentaParaPresupuesto(
      { importe, cat, source: String(fila.source) }, bancosDeGastoDiario(st?.data),
    );
    // `spent` va con la cifra que PINTA la app (shown), no con el bruto: el widget y la cabecera
    // de Gastos tienen que decir lo mismo («misma cifra en todos sitios», 2026-08-05).
    //
    // `budgetLeft` y `counts` son para el WIDGET con la app cerrada (bug 2026-08-17: el widget
    // decía «891 gastado · quedan 109» y a la vez «✅ Puedes gastar 324 €»). El widget necesita
    // DOS topes: lo que deja el presupuesto (esto) y la liquidez segura de la cuenta de gasto
    // (`safeLiq`), que solo sabe la app porque sale de simular el mes día a día con fijos, deudas
    // y traspasos. Aquí se manda el que el servidor SÍ puede calcular exacto; el nativo baja el
    // otro por su cuenta con `counts` y se queda con el mínimo de los dos. Deliberadamente NO se
    // reimplementa `safeLiq` en el servidor: sería la tercera copia de la misma regla, y de esa
    // duplicación ya salieron los dos últimos bugs de presupuesto.
    month = {
      periodStart: desdeMs,
      readAt,
      eventKey: eventKey || "",
      expenseKey: encodeURIComponent(fecha.slice(0, 10) + "|" + importe + "|" + comercio),
      spent: stats.shown,
      shownDelta: +(stats.shown - sinEsta.shown).toFixed(2),
      budget,
      against: after,
      // −1 = «no hay dato», y así el nativo distingue esto de un `budgetLeft` de 0 € de verdad.
      // Importa porque la APK puede llegar antes que el despliegue de esta función: sin sentinela,
      // un widget nuevo contra un ingest viejo leería 0 y pintaría «Puedes gastar 0 €».
      budgetLeft: budget > 0 ? +Math.max(0, budget - after).toFixed(2) : -1,
      againstDelta: +(stats.against - sinEsta.against).toFixed(2),
      counts: mueveElPresupuesto ? 1 : 0,
      // Una inversión/traspaso no gasta presupuesto, pero sí sale del efectivo de TR. El Saveback
      // no: lo pone TR y se invierte sin pasar por tu efectivo (misma regla que `expenseCountsCash`).
      cashCounts: obName === NOMBRE_RECOMPENSA.saveback ? 0 : 1,
    };
    // El widget es opcional: un fallo de su lectura no retira `month`. Los umbrales del aviso
    // sí necesitan su foto (#860): sin ella no se sabe la cifra de Inicio y no se adivina.
    try {
      widgetDiag.motivo = "error";
      const start = widgetStart(st?.data, readAt, widgetDiag);
      if (start != null) {
        widgetDiag.motivo = "lectura-incompleta";
        const widgetRows = await readWidgetRows(supabase, userId, start);
        if (widgetRows != null) widget = snapshotConMotivo(widgetDiag, () => widgetSnapshot(st?.data, widgetRows, readAt, {
            id: String(ackId), event: eventKey || "", key: String(month.expenseKey),
          }, userId, widgetDiag));
      }
    } catch (_) { widgetDiag.motivo = "error"; /* month y alert siguen disponibles */ }
    // Umbrales 50/80/95/100 (2026-07-18) con la cifra de Inicio, de la foto v2 (#860): ver `alertaDePresupuesto`.
    // Sin foto (APK anteriores, widget caído) se avisa con la regla del mes de Inicio, no con el bruto:
    // los ingresos pequeños y los Bizum recibidos devuelven margen; un ingreso grande (≥200 €, no Bizum)
    // puede ser la nómina y no se resta, así que en la duda el aviso se queda corto, nunca de más.
    const sinGrandes = visibles.filter((r) => !(Number(r.importe) <= -200 && r.cat !== "bizum"));
    const comoInicio = statsDelMes(sinGrandes, { ...monthData, settings: { ...monthData.settings, gTotalMode: "net" } }, desdeMs);
    if (tipo === "gasto") alert = alertaDePresupuesto(importe, mueveElPresupuesto, widget, { budget, against: Math.max(0, comoInicio.against) });
  } catch (_) { /* opcional; el movimiento ya está guardado */ }
  await sinBloquear(logIngestWidget(supabase, userId, widget, widgetDiag));

  // Sin foto, el móvil necesita saber si es que ha empezado otro ciclo: solo el código, y con foto no viaja.
  return json({ ok: true, tipo, fecha, importe, comercio, comercio_visto: comercioVisto, cat, nota: nota || null,
    ack: ackId, alert, month, widget, widgetMotivo: widget ? undefined : widgetDiag.motivo });
}

function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Telemetría solo-admin: los fallos del ingest eran INVISIBLES (pasaban en el servidor, lejos
// de la app → app_events no se enteraba y el gasto "desaparecía" sin rastro — bug 2026-07-11).
// Best-effort: nunca rompe el ingest.
// deno-lint-ignore no-explicit-any
async function logIngestError(supabase: any, userId: string | null, message: string,
  detail: Record<string, string | number | boolean | null> = {}) {
  try {
    if (!userId) return;
    // Incluso code/currency vienen de otra frontera: solo admitimos valores de su contrato.
    const safe: Record<string, string | number> = {};
    if (["23505", "23503", "23502", "42501", "42703", "42P01", "PGRST204", "race_check", "dup_delete", "release"].includes(String(detail.code))) safe.code = String(detail.code);
    if (["wallet", "tr", "myinvestor"].includes(String(detail.source))) safe.source = String(detail.source);
    if (typeof detail.currency === "string" && /^[A-Z]{3}$/.test(detail.currency)) safe.currency = detail.currency;
    const label = message.startsWith("sin tipo de cambio para ") ? "sin tipo de cambio" : message;
    const messages = ["sin tipo de cambio", "faltan las columnas de divisa (migración 0020): apuntado solo en euros", "no se pudo guardar el gasto", "no se pudo cerrar la comprobación anti-duplicado: queda pendiente y fuera de las cifras", "se detectó el aviso duplicado pero no se pudo retirar: queda fuera de las cifras", "no se pudo confirmar el gasto: queda pendiente y fuera de las cifras"];
    await supabase.from("app_events").insert({
      user_id: userId, email: null, kind: "error",
      message: "INGEST: " + (messages.includes(label) ? label : "error"),
      detail: Object.keys(safe).length ? JSON.stringify(safe).slice(0, 1000) : null,
      app_version: "edge", platform: "android",
    });
  } catch (_) { /* opcional */ }
}

/* RASTRO EN LOS LOGS DE LA FUNCIÓN (F6, 3/12/2026). Lo de `app_events` es best-effort: si el
   insert falla, o el descarte ocurre antes de saber de quién es (sin token, token inválido, freno),
   no queda nada y un «no me entró un gasto» no se puede seguir. Una línea JSON por descarte en
   `supabase functions logs ingest`, con lo mínimo para atribuirlo: motivo, fuente, longitudes y
   los 4 últimos caracteres del usuario. Nunca importe, comercio, texto, token ni id completo: esos
   logs los ve cualquiera con acceso al proyecto y no caducan cuando el usuario borra su cuenta. */
function logDescarte(motivo: string, campos: Record<string, string | number> = {}) {
  console.warn(JSON.stringify({ ev: "ingest_descarte", motivo: String(motivo).slice(0, 80), ...campos }));
}
function colaId(id: string | null): string {
  return id ? String(id).slice(-4) : "";
}

/* Rastro de un descarte (14/9). Solo del usuario del token y sin contenido de la notificación:
   motivo, fuente y longitudes bastan para distinguir vacío/formato/duplicado sin retener dinero. */
// deno-lint-ignore no-explicit-any
async function logIngestSkip(supabase: any, userId: string | null, motivo: string, fuente: string,
  textLength: number, titleLength: number) {
  try {
    if (!userId) return;
    await supabase.from("app_events").insert({
      user_id: userId, email: null, kind: "ingest_skip",
      message: ("INGEST skip: " + motivo).slice(0, 200),
      detail: JSON.stringify({ source: fuente, textLength, titleLength }),
      app_version: "edge", platform: "android",
    });
  } catch (_) { /* opcional */ }
}

/* Rastro de la foto del widget (28/11). El «Abre la app» tras un cobro no se podía atribuir: no
   quedaba qué alcance devolvió ingest ni por qué salió sin foto. El alcance lleva el límite y las
   claves de nómina (fecha+importe+comercio), así que solo sale su huella SHA-256 (comparable con la
   que guarda el widget) y QUÉ piezas difieren, nunca su contenido. */
const SCOPE_PARTES = ["version", "inicio", "tipo", "modo", "listas", "limite", "bancos", "bancoWidget"];
async function huella(texto: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(buf).slice(0, 8), b => b.toString(16).padStart(2, "0")).join("");
}
// deno-lint-ignore no-explicit-any
async function logIngestWidget(supabase: any, userId: string, widget: Record<string, number | string> | null, d: WidgetDiag) {
  try {
    const motivo = widget ? "ok" : String(d.motivo || "error").slice(0, 40);
    const detail: Record<string, string | number | string[]> = { motivo };
    if (d.kind === "mes" || d.kind === "ciclo") detail.kind = d.kind; // lista cerrada: el valor llega del estado del cliente
    if (Number.isSafeInteger(d.start)) detail.desde = new Date(d.start!).toISOString();
    if (Number.isSafeInteger(d.end)) detail.hasta = new Date(d.end!).toISOString();
    const scope = widget ? String(widget.scope) : d.edgeScope;
    if (scope) detail.scope = await huella(scope);
    if (d.appScope != null && d.appScope !== scope) {
      detail.appScope = d.appScope ? await huella(d.appScope) : "";
      let a: unknown[] = [], b: unknown[] = [];
      try { a = JSON.parse(d.appScope); b = JSON.parse(String(scope)); } catch (_) { /* huella basta */ }
      if (Array.isArray(a) && Array.isArray(b)) detail.difiere = SCOPE_PARTES
        .filter((_, i) => JSON.stringify(a[i]) !== JSON.stringify(b[i]))
        .concat(a.length !== b.length ? ["longitud"] : []);
    }
    await supabase.from("app_events").insert({
      user_id: userId, email: null, kind: "ingest_widget",
      message: ("INGEST widget: " + motivo).slice(0, 200),
      detail: JSON.stringify(detail).slice(0, 1000),
      app_version: "edge", platform: "android",
    });
  } catch (_) { /* opcional */ }
}
