// Carga el motor nuevo de categorías y su catálogo (misma fuente que la app), antes de clasificar.
import "../_shared/categorias_catalogo.js";
import "../_shared/categorias_motor.js";
// ============================================================
// Edge Function: categorize
// Sugiere categoría de gasto VARIABLE a partir del comercio.
// 1) Keywords locales (mismas que ingest) — gratis, offline-ish.
// 2) Si cae en "otros" y hay OPENAI_API_KEY → un shot LLM acotado
//    a la lista de categorías (sin inventar ids).
// Auth: JWT de usuario (verify_jwt en deploy). No envía importes.
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.110.0";
import { categorizar } from "../_shared/ingest_logic.ts";
import { withCors } from "../_shared/cors.ts";
import { rateLimit } from "../_shared/ratelimit.ts";
import { readInput } from "../_shared/request_body.ts";
import { cuentaVeterana, cupoGlobal } from "../_shared/cupos.ts";

// Misma lista que CATEGORIES en src/modules/00-core.js (más "otros").
// Si añades una categoría y no está aquí, la IA no puede devolverla — el test
// `categories` aborta si falta alguna.
const ALLOWED = [
  "super", "pan", "bares", "cine", "padel", "heladeria", "ia", "ocio", "gaming", "viajes",
  "transporte", "gasolina", "taxi", "parking", "multas", "zona_azul", "peajes", "coche", "agua", "luz", "gas", "tasas", "recibos", "compras", "educacion",
  "salud", "pelu", "belleza", "mascotas", "hogar", "regalos", "joyeria", "ropa", "seguros", "deporte", "comisiones",
  "vivienda", "telefonia", "suscripciones", "juego", "tabaco", "hijos", "donaciones", "autonomo", "otros",
] as const;

const HINTS =
  "super=supermercado; pan=panadería; bares=restaurantes y comida a domicilio; " +
  "cine=cines y entradas; padel=pádel; heladeria=helados; " +
  "ia=herramientas de inteligencia artificial (ChatGPT, Claude, Cursor); ocio=ocio y salidas (museos, bolera, parques, feria y atracciones de feria); gaming=videojuegos (Steam); " +
  "viajes=hoteles, vuelos, cruceros; transporte=metro, tren, bus y recarga eléctrica; " +
  "gasolina=carburante y gasolineras; taxi=taxi y viajes con conductor, no comida a domicilio; parking=aparcamiento; coche=mantenimiento del vehículo (taller, ITV, lavado, neumáticos, recambios); " +
  "multas=multas explícitas o sanciones de tráfico; zona_azul=zona azul o estacionamiento regulado explícitos; peajes=cobro explícito de peaje; " +
  "Una administración sola no prueba multa; una app de parking sola no prueba zona azul; una autopista sola no prueba peaje. Sin ese detalle conserva la categoría general; " +
  "Una marca como Repsol sola no prueba carburante: conserva transporte si no hay indicio de gasolina, luz o gas; " +
  /* Tres categorías donde antes había una. A la IA se le dice explícitamente qué hacer con las
     comercializadoras que venden luz Y gas, porque si no se inventa una de las dos: van a `luz`,
     igual que en las palabras clave del cliente y del servidor. */
  "agua=recibo del agua (Aigües, Agbar, Aqualia); luz=electricidad, y también las " +
  "comercializadoras que venden luz y gas a la vez (Naturgy, Endesa, Iberdrola); " +
  "gas=gas cuando el nombre lo dice claramente (Nedgia, «gas natural», butano); " +
  "tasas=impuestos y tasas, no multas explícitas; " +
  "recibos=facturas periódicas que no son teléfono, vivienda ni seguro (alarma, otras); " +
  "compras=ropa y tiendas; educacion=cursos y colegios; salud=farmacia, médico, seguro médico; " +
  "pelu=peluquería y barbería; belleza=estética, uñas, depilación, perfumería y cosmética; mascotas=veterinario y pienso; hogar=IKEA, bricolaje; " +
  "regalos=flores y regalos; joyeria=joyas; ropa=ropa y calzado; seguros=aseguradoras y pólizas no médicas; deporte=gimnasio y deporte; comisiones=comisiones y cuotas del banco; vivienda=alquiler del piso, hipoteca, comunidad de vecinos, trastero; telefonia=móvil, fibra e internet, teléfono fijo; suscripciones=streaming, música, nube y apps de pago mensual (Netflix, Spotify, YouTube Premium, Real-Debrid, iCloud); juego=lotería, ONCE, apuestas, casino y bingo; tabaco=estanco y vapeo; hijos=guardería, comedor escolar, extraescolares, juguetes, bebé, canguro; donaciones=ONG, parroquia y micromecenazgo; autonomo=cuota de autónomos, gestoría del autónomo, coworking, colegio profesional; otros=solo si no encaja ninguna. " +
  /* PASARELAS DE PAGO (rechazo suyo del 12/9: «Mangopay» → Compras). Las palabras clave YA lo
     dejan en `otros` —«mango» está en KW_PALABRA y no casa dentro de MANGOpay—, pero entonces
     se le pregunta al modelo, que lee «Mango» y contesta Compras. Y no es una tienda: es la
     pasarela que cobra por Vinted. El nombre de un intermediario NO dice qué se compró, así que
     inventarle categoría es adivinar. Regla de familia, no un parche de un comercio. */
  "REGLA: si el nombre es una pasarela de pago o un intermediario de cobro (mangopay, stripe, " +
  "paypal, sumup, redsys, adyen, izettle, checkout.com, payco, worldline, ceca), responde " +
  "`otros`: ese nombre no dice qué se compró, solo quién cobró.";

// El origen permitido lo pone `withCors` en la respuesta (lista blanca, ../_shared/cors.ts).
const cors = { "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };

function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(withCors(async (req: Request) => {
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);

  const input = await readInput(req, "categorize");
  if (!input.ok) return json({ ok: false, error: input.status === 400 ? "merchant" : input.error }, input.status);

  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ ok: false, error: "auth" }, 401);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: auth } } },
  );
  const { data: { user }, error: uerr } = await supabase.auth.getUser();
  if (uerr || !user) return json({ ok: false, error: "auth" }, 401);

  const merchant = String(input.body.merchant).trim().slice(0, 120);
  if (!merchant) return json({ ok: false, error: "merchant" }, 400);

  const kw = categorizar(merchant);
  if (kw !== "otros") {
    return json({ ok: true, category: kw, source: "kw" });
  }

  const apiKey = Deno.env.get("OPENAI_API_KEY") || "";
  if (!apiKey) {
    return json({ ok: true, category: "otros", source: "kw", ai: false });
  }

  /* CONSENTIMIENTO (privacidad-openai, OK suyo 06/12): el nombre del comercio solo sale hacia
     OpenAI si la petición trae `aiOk:true`, que un cliente solo puede poner tras un consentimiento
     expreso. La app actual no llama aquí (clasifica en local; e2e apuntar-sugerencia lo vigila).
     Sin él: palabras clave y «otros», como sin clave. Lo cuenta public/privacy*.html. */
  if (input.body.aiOk !== true) {
    return json({ ok: true, category: "otros", source: "kw", ai: "consent" });
  }

  /* FRENO POR USUARIO SOLO EN EL CAMINO DE PAGO (13/9, SEC-02 y brief «sugerir al escribir»).
     Hasta ahora esto se pedía a mano, gasto a gasto. En cuanto Apuntar lo pida al escribir el
     concepto, un bucle del cliente o un dedo nervioso serían llamadas al LLM que cuestan dinero.
     Las palabras clave de arriba no se frenan (son gratis). Al pasarse NO se devuelve 429: se
     contesta «otros» con `ai:"limit"`, igual que cuando el modelo falla, para que la app no
     enseñe un error por algo que no es culpa de nadie. 40 cada 10 minutos da de sobra para
     apuntar a mano. Si el propio limitador falla, deja pasar (regla de ratelimit.ts). */
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const gate = await rateLimit(admin, "categorize-ai:" + user.id, 40, 600);
  if (!gate.ok) {
    return json({ ok: true, category: "otros", source: "kw", ai: "limit" });
  }
  /* Y UN TOPE AL DÍA, POR USUARIO Y DE TODOS (P2-06, auditoría del 14/11). Con el registro abierto,
     40 cada 10 minutos por cuenta no ponía techo a nada: bastaba con abrir cuentas. Las de menos de
     una semana comparten un cupo global aparte y menor (`_shared/cupos.ts`), así un bucle de altas
     no deja a la familia sin sugerencias. Al pasarse, lo mismo que arriba: «otros», nunca un error. */
  const veterana = cuentaVeterana(user.created_at);
  const global = cupoGlobal("categorize-ai", "day", veterana, { veterana: 3000, nueva: 300 }, 86400);
  for (const [bucket, limit] of [["categorize-ai-day:" + user.id, veterana ? 300 : 60], [global.bucket, global.limit]] as const) {
    const daily = await rateLimit(admin, bucket, limit, 86400);
    if (!daily.ok) return json({ ok: true, category: "otros", source: "kw", ai: "limit" });
  }

  try {
    const prompt =
      "Clasifica este comercio de un gasto personal en España. " +
      "Devuelve SOLO un JSON {\"category\":\"id\"}. Ids: " +
      ALLOWED.join(", ") +
      ". Significado: " + HINTS +
      " Prefiere una categoría real a otros. Comercio: " + JSON.stringify(merchant);

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: Deno.env.get("OPENAI_MODEL") || "gpt-4o-mini",
        temperature: 0,
        max_tokens: 40,
        messages: [
          { role: "system", content: "Responde solo JSON válido." },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!res.ok) {
      return json({ ok: true, category: "otros", source: "kw", ai: "error" });
    }
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || "";
    const m = String(text).match(/\{[\s\S]*\}/);
    let cat = "otros";
    if (m) {
      try {
        const parsed = JSON.parse(m[0]);
        const id = String(parsed.category || "").toLowerCase();
        if ((ALLOWED as readonly string[]).indexOf(id) >= 0) cat = id;
      } catch (_) { /* */ }
    }
    return json({ ok: true, category: cat, source: cat === "otros" ? "kw" : "ai" });
  } catch (_) {
    return json({ ok: true, category: "otros", source: "kw", ai: "error" });
  }
}));
