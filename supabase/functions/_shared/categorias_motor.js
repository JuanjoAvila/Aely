/* MOTOR DE CATEGORÍAS DE COMERCIOS, sin conexión y sin IA (pieza de categorías, 28/12/2026).
   Fuente única: lo cargan la app (public/categorias-motor.js, aparte del index por el presupuesto de
   tamaño), el servidor (ingest_logic.ts) y el adaptador tools/categorias/clasificar.mjs.

   Solo completa lo que hoy queda en «otros»: quien llama ya ha aplicado lo que enseñó el usuario, el
   cajero y las reglas de siempre. Así ningún gasto que hoy sale bien cambia de cajón, y lo enseñado
   sigue ganando porque se mira antes de llegar aquí.

   Orden: catálogo de marcas → MCC del banco → palabras que lo dicen solas. Si nada contesta, «otros».
   Mejor «otros» que equivocarse: un Bizum, una transferencia, un recibo sin comercio o dos marcas de
   categorías distintas en el mismo nombre no reciben categoría. */
(function (g) {
  "use strict";
  var cat = g.FUVY_CATALOGO_CATEGORIAS || null;

  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
  }
  // Pasarelas y datáfonos que el banco pone delante del comercio real: «SUMUP *BAR PEPE».
  var PASARELA = /^(?:sumup|izettle|zettle|paypal|sq|square|stripe|redsys|pay)\s*\*?\s*/;
  // Movimientos que no son una compra en un comercio: no se les inventa categoría.
  var NO_COMERCIO = /\b(?:bizum|transferencia|transf|transfer|traspaso|traspas|transaccio propia|nomina|abono nomina|recibo devolucion|devolucion recibo)\b/;
  var GENERICO = /^(?:compra|compras|pago|pagos|tarjeta|recibo|cargo|adeudo|movimiento|operacion|cuota|factura|otros|varios)$/;

  var idx = null;
  function indice() {
    if (idx || !cat) return idx;
    idx = { marcas: Object.create(null), palabras: Object.create(null), maxMarca: 1, maxPal: 1 };
    var k;
    for (k in cat.marcas) { idx.marcas[k] = cat.marcas[k]; idx.maxMarca = Math.max(idx.maxMarca, k.split(" ").length); }
    // Las palabras de hoy van primero; las nuevas en cinco idiomas completan.
    for (k in cat.palabrasActuales) { var w = norm(k); if (w && !idx.palabras[w]) idx.palabras[w] = [cat.palabrasActuales[k], "palabra_actual"]; }
    for (k in cat.palabras) { var p = norm(k); if (p) idx.palabras[p] = cat.palabras[k]; }
    for (k in idx.palabras) idx.maxPal = Math.max(idx.maxPal, k.split(" ").length);
    return idx;
  }

  // Sin herencia: «constructor» o «toString» no son marcas ni palabras.
  function propio(o, k) { return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined; }

  function frases(tokens, max) {
    var out = [];
    for (var i = 0; i < tokens.length; i++) {
      for (var n = Math.min(max, tokens.length - i); n >= 1; n--) out.push({ t: tokens.slice(i, i + n).join(" "), i: i, n: n });
    }
    return out;
  }

  function respuesta(categoria, tipo, seguridad, motivo) {
    return { categoria: categoria, tipo: tipo || null, seguridad: seguridad, motivo: motivo };
  }

  /* Busca marcas como palabras enteras. Gana la más larga; si dos marcas distintas de categorías
     distintas caben igual, no se sabe cuál es y se deja. */
  function porMarca(tokens) {
    var I = indice(); if (!I) return null;
    var fs = frases(tokens, I.maxMarca), mejor = null, empate = false;
    for (var j = 0; j < fs.length; j++) {
      var c = propio(I.marcas, fs[j].t);
      if (!c || CORRIENTE[fs[j].t] && !soloLaMarca(tokens, fs[j].t)) continue;
      if (!mejor || fs[j].n > mejor.n) { mejor = { n: fs[j].n, c: c, t: fs[j].t }; empate = false; }
      else if (fs[j].n === mejor.n && c !== mejor.c) empate = true;
    }
    if (!mejor) {
      // Nombre cortado por el banco («MEDIA MARK» por «media markt»): solo si lo que hay es el
      // principio de UNA sola marca, mide al menos 8 letras y a la marca le falta poco.
      var todo = tokens.join(" ");
      if (todo.length >= 8) {
        var cand = null, cats = {};
        for (var m in I.marcas) {
          if (m.length > todo.length && m.length - todo.length <= 3 && m.indexOf(todo) === 0 && m.charAt(todo.length) !== " ") {
            cats[I.marcas[m]] = 1; cand = m;
          }
        }
        var ks = Object.keys(cats);
        if (cand && ks.length === 1) return respuesta(ks[0], (cat.tipos && cat.tipos[cand]) || "marca", "media", "marca_cortada:" + cand);
      }
      return null;
    }
    if (empate) return respuesta("otros", null, "baja", "marcas_ambiguas");
    return respuesta(mejor.c, (cat.tipos && cat.tipos[mejor.t]) || "marca", "alta", "marca:" + mejor.t);
  }

  // MCC ISO 18245 → categoría. Los que ya usa categoryOfBankTx se repiten igual; los ambiguos
  // (4900 suministros, 5999 comercios varios, 6011 cajero) no están a propósito.
  var MCC = {
    "5411": "super", "5422": "super", "5441": "super", "5451": "super", "5499": "super", "5462": "pan",
    "5811": "bares", "5812": "bares", "5813": "bares", "5814": "bares",
    "5541": "gasolina", "5542": "gasolina", "5983": "gasolina", "4121": "taxi",
    "4111": "transporte", "4112": "transporte", "4131": "transporte", "4789": "transporte", "7523": "parking",
    "4784": "peajes", "5511": "coche", "5532": "coche", "5533": "coche", "7531": "coche", "7538": "coche", "7542": "coche",
    "5912": "salud", "8011": "salud", "8021": "salud", "8031": "salud", "8041": "salud", "8042": "salud", "8043": "salud", "8049": "salud", "8062": "salud", "8071": "salud", "8099": "salud",
    "5611": "ropa", "5621": "ropa", "5631": "ropa", "5641": "ropa", "5651": "ropa", "5661": "ropa", "5691": "ropa", "5699": "ropa",
    "5944": "joyeria", "5945": "hijos", "5942": "compras", "5732": "compras", "5943": "compras", "5311": "compras", "5331": "compras", "5399": "compras",
    "5712": "hogar", "5713": "hogar", "5714": "hogar", "5719": "hogar", "5722": "hogar", "5211": "hogar", "5231": "hogar", "5251": "hogar", "5261": "hogar",
    "4814": "telefonia", "4812": "telefonia", "4899": "suscripciones", "5968": "suscripciones",
    "5815": "compras", "5816": "gaming", "5817": "compras", "5818": "compras",
    "6300": "seguros", "5960": "seguros",
    "8211": "educacion", "8220": "educacion", "8241": "educacion", "8244": "educacion", "8249": "educacion", "8299": "educacion", "8351": "hijos",
    "7997": "deporte", "7941": "deporte", "5655": "deporte", "5941": "deporte",
    "7832": "cine", "7922": "ocio", "7929": "ocio", "7991": "ocio", "7996": "ocio", "7998": "ocio", "7999": "ocio",
    "7011": "viajes", "4511": "viajes", "4722": "viajes", "4411": "viajes", "7012": "viajes",
    "7995": "juego", "7800": "juego", "7801": "juego", "7802": "juego", "5993": "tabaco",
    "7230": "pelu", "7297": "belleza", "7298": "belleza", "5977": "belleza",
    "742": "mascotas", "0742": "mascotas", "5995": "mascotas", "8398": "donaciones",
    "9311": "tasas", "9222": "multas", "9399": "tasas"
  };

  function porPalabra(tokens) {
    var I = indice(); if (!I) return null;
    var fs = frases(tokens, I.maxPal), mejor = null, empate = false;
    for (var j = 0; j < fs.length; j++) {
      var f = fs[j].t, p = propio(I.palabras, f);
      // Plural sencillo: «farmacias», «panaderias».
      if (!p && f.length > 4 && f.charAt(f.length - 1) === "s") p = propio(I.palabras, f.slice(0, -1));
      if (!p) continue;
      // «nails bar» y parecidos: la palabra «bar» no manda si delante hay otra de belleza.
      if (p[0] === "bares" && fs[j].t === "bar" && /\b(?:nails?|brows?|lash|manicura|pedicura|wax)\b/.test(tokens.join(" "))) continue;
      if (!mejor || fs[j].n > mejor.n) { mejor = { n: fs[j].n, p: p, t: f }; empate = false; }
      else if (fs[j].n === mejor.n && p[0] !== mejor.p[0]) empate = true;
    }
    if (!mejor) return null;
    if (empate) return respuesta("otros", null, "baja", "palabras_ambiguas");
    return respuesta(mejor.p[0], mejor.p[1] || "palabra", mejor.p[1] === "palabra_actual" ? "media" : "media", "palabra:" + mejor.t);
  }

  // Palabra cortada por el banco al final («MARISQUERI», «RESTAURAN»): solo si es el principio de UNA
  // palabra de negocio de al menos 6 letras y le faltan como mucho 4.
  function porPalabraCortada(tokens) {
    var I = indice(); if (!I || !tokens.length) return null;
    var cats = {}, hallada = null;
    for (var ti = 0; ti < tokens.length; ti++) {
      var ult = tokens[ti];
      if (ult.length < 6) continue;
      for (var k in I.palabras) {
        if (k.indexOf(" ") >= 0 || k.length < 6 || k.length <= ult.length || k.length - ult.length > 4) continue;
        if (k.indexOf(ult) === 0) { cats[I.palabras[k][0]] = 1; hallada = k; }
      }
    }
    var ks = Object.keys(cats);
    if (ks.length !== 1) return null;
    var r = respuesta(ks[0], "palabra_cortada", "media", "palabra_cortada:" + hallada);
    r.segura = true;
    return r;
  }

  // Otra palabra de negocio que no sea «casa», «can» ni «rincon»: esas solas no dicen el negocio.
  function otroNegocio(tokens) {
    var I = indice();
    for (var j = 0; j < tokens.length; j++) {
      var t = tokens[j];
      if (REST[t] || t === "casa" || t === "can" || t === "rincon") continue;
      if (propio(I.palabras, t) || t.length > 4 && t.charAt(t.length - 1) === "s" && propio(I.palabras, t.slice(0, -1))) return true;
      var m = propio(I.marcas, t);
      if (m && !CORRIENTE[t]) return true;
    }
    return false;
  }
  // «aguas» solo como empresa de aguas: «aguas de <sitio>», «aguas municipales», «empresa de aguas».
  function aguasEmpresa(tokens) {
    var s = tokens.join(" ");
    return /\baguas de [a-z]/.test(s) || /\baguas municipal/.test(s) || /\bempresa (?:de )?aguas\b/.test(s);
  }
  /* COINCIDENCIAS (tercera tanda, 28/12/2026). Marcas y palabras se miran juntas:
     - si una coincidencia contiene a otra más corta, gana la larga y específica («movistar plus»
       sobre «movistar», «peluqueria canina» sobre «peluqueria»);
     - un canal de venta («online») no cambia la categoría de la marca («carrefour online» sigue
       siendo la de «carrefour»);
     - entre coincidencias que no se pisan, manda la que va antes: la palabra principal del nombre
       («BAR RESTAURANTE el rincón», «BARBERIA el corte»);
     - a igual sitio y largo, la marca va antes que la palabra de hoy.
     Las palabras no entran en un cargo de tarjeta antes del MCC (`sinPalabras`). */
  /* MARCAS QUE SON PALABRAS CORRIENTES (cuarta tanda, 28/12/2026). «suma», «tier», «bird»… son
     marcas, pero también palabras de cualquier nombre. Solo valen si son el nombre entero, quitando
     números, tienda, ciudad, país, canal y forma jurídica; con otra palabra al lado no cuentan, y
     manda la palabra de negocio que haya («Tier Veterinaria» → mascotas, «Tiger Sushi» → bares). */
  var CORRIENTE = {};
  "suma tier bird normal action tiger lime bolt wic podo cursor avia".split(" ").forEach(function (w) { CORRIENTE[w] = 1; });
  var RELLENO = {};
  ("tienda tiendas store stores shop botiga online www com es eu sl slu sa sau cb scp sccl ltd inc gmbh bv srl co " +
   "madrid barcelona valencia sevilla zaragoza malaga murcia palma bilbao alicante cordoba valladolid vigo gijon hospitalet coruna granada elche oviedo badalona terrassa sabadell jerez mostoles alcobendas getafe fuenlabrada leganes santander burgos salamanca toledo girona lleida tarragona reus castellon almeria jaen huelva cadiz marbella copenhagen copenhag london paris lisboa porto").split(" ").forEach(function (w) { RELLENO[w] = 1; });
  function soloLaMarca(tokens, marca) {
    var quedan = tokens.filter(function (t) { return !RELLENO[t] && !/^\d+$/.test(t); });
    return quedan.length === 1 && quedan[0] === marca;
  }
  // «rest», «rte» y «rtte» solo como abreviatura delante de un nombre, y sin otra palabra de negocio.
  var REST = { rest: 1, rte: 1, rtte: 1 };
  function porCoincidencia(tokens, sinPalabras) {
    var I = indice(); if (!I) return null;
    var cs = [], fs = frases(tokens, Math.max(I.maxMarca, I.maxPal)), j, f, c, p;
    var negocio = null;
    for (j = 0; j < fs.length && negocio === null; j++) {
      var q = propio(I.palabras, fs[j].t);
      if (q && !CORRIENTE[fs[j].t] && !REST[fs[j].t] && fs[j].t !== "aguas") negocio = true;
    }
    for (j = 0; j < fs.length; j++) {
      f = fs[j];
      c = propio(I.marcas, f.t);
      if (c && CORRIENTE[f.t] && !soloLaMarca(tokens, f.t)) c = null;
      if (c && / online$/.test(f.t)) { var base = propio(I.marcas, f.t.replace(/ online$/, "")); if (base) c = base; }
      if (c) cs.push({ i: f.i, n: f.n, c: c, t: f.t, marca: true });
      if (sinPalabras) continue;
      p = propio(I.palabras, f.t);
      if (!p && f.t.length > 4 && f.t.charAt(f.t.length - 1) === "s") p = propio(I.palabras, f.t.slice(0, -1));
      if (!p) continue;
      if (p[0] === "bares" && f.t === "bar" && /\b(?:nails?|brows?|lash|manicura|pedicura|wax)\b/.test(tokens.join(" "))) continue;
      if (CORRIENTE[f.t] && !soloLaMarca(tokens, f.t)) continue;
      if (REST[f.t] && (f.i !== 0 || tokens.length < 2 || otroNegocio(tokens))) continue;
      if (f.t === "aguas" && !aguasEmpresa(tokens)) continue;
      cs.push({ i: f.i, n: f.n, c: p[0], t: f.t, marca: false, tipo: p[1] });
    }
    if (!cs.length) {
      var m = porMarca(tokens);
      return m;
    }
    // Fuera las contenidas en otra más larga.
    var vivas = cs.filter(function (a) {
      return !cs.some(function (b) { return b.n > a.n && b.i <= a.i && a.i + a.n <= b.i + b.n; });
    });
    vivas.sort(function (a, b) { return a.i - b.i || b.n - a.n || (b.marca ? 1 : 0) - (a.marca ? 1 : 0); });
    var mejor = vivas[0];
    // Empate de sitio y largo entre categorías distintas: no se sabe cuál es.
    for (j = 1; j < vivas.length; j++) {
      var v = vivas[j];
      if (v.i === mejor.i && v.n === mejor.n && v.c !== mejor.c && v.marca === mejor.marca) return respuesta("otros", null, "baja", "coincidencias_ambiguas");
      // Se pisan en parte, con el mismo largo y otra categoría: tampoco se sabe.
      if (v.i !== mejor.i && v.i < mejor.i + mejor.n && v.n === mejor.n && v.c !== mejor.c) return respuesta("otros", null, "baja", "coincidencias_ambiguas");
    }
    var r;
    if (mejor.marca) {
      r = respuesta(mejor.c, (cat.tipos && cat.tipos[mejor.t]) || "marca", "alta", "marca:" + mejor.t);
      r.segura = true;
      var s = tokens.join(" ");
      if (/\b(?:repsol|cepsa|shell|bp|galp|moeve)\b/.test(s) && /\b(?:luz|gas natural|recarga|electrica|electric|charging)\b/.test(s)) r.segura = false;
      if (/\b(?:endesa|naturgy|iberdrola|totalenergies)\b/.test(s) && /\bgas\b/.test(s)) { r.categoria = "gas"; r.motivo = "marca_gas"; }
      return r;
    }
    r = respuesta(mejor.c, mejor.tipo || "palabra", "media", "palabra:" + mejor.t);
    if (mejor.c !== "otros") r.segura = true;
    return r;
  }

  function preparar(nombre) {
    var s = norm(nombre);
    var crudo = String(nombre || "").toLowerCase();
    if (PASARELA.test(s) && /\*/.test(crudo)) s = s.replace(PASARELA, "");
    return s;
  }

  /* Devuelve {categoria, tipo, seguridad, motivo}. `o.mcc` solo si el banco lo da; `o.sinPalabras`
     para el paso anterior al MCC en un cargo de tarjeta. */
  /* Nombre de persona con una palabra de oficio dentro («PEDRO BARBERO», «MARIA BARROSO FORN»):
     nombre de pila delante y ninguna señal de negocio → no se inventa categoría. */
  var PILA = {};
  ("antonio manuel jose francisco david juan javier daniel carlos jesus alejandro miguel rafael pedro angel pablo sergio fernando jorge luis alberto alvaro adrian diego raul ivan ruben oscar ramon vicente andres joaquin santiago mario marcos iker unai marc jordi josep joan mikel xabier enric pau pol hugo martin nicolas samuel mario maria carmen ana isabel laura cristina marta lucia elena sara paula pilar rosa andrea patricia alba clara nuria silvia beatriz raquel teresa dolores josefa antonia montserrat neus laia marina lucia sofia martina valeria julia noa daniela alba claudia").split(" ").forEach(function (n) { PILA[n] = 1; });
  var NEGOCIO = /\b(?:sl|slu|sa|cb|bar|restaurante|restaurant|cafe|cafeteria|farmacia|panaderia|barberia|peluqueria|supermercado|tienda|clinica|taller|hotel|forn de|pasteleria)\b/;
  function personaConOficio(tokens, s) {
    if (tokens.length < 2 || tokens.length > 4 || !PILA[tokens[0]] || NEGOCIO.test(s)) return false;
    return tokens.every(function (t) { return /^[a-z]+$/.test(t); });
  }
  // «CASA <nombre>», «CAN <nombre>» y «EL RINCON DE <nombre>»: no bastan para decir bares.
  var DUDA_BARES = /^(?:casa|can) [a-z]+(?: [a-z]+)?$|^el rincon de [a-z]+/;

  var marcaCorrienteAparte = false;
  function clasificar(nombre, o) {
    o = o || {};
    if (!cat) return respuesta("otros", null, "baja", "catalogo_no_cargado");
    var s = preparar(nombre);
    if (!s || GENERICO.test(s)) return respuesta("otros", null, "baja", "sin_comercio");
    if (NO_COMERCIO.test(s)) return respuesta("otros", null, "baja", "no_es_comercio");
    var tokens = s.split(" ").filter(function (x) { return x && !/^\d+$/.test(x); });
    marcaCorrienteAparte = tokens.some(function (t) { return CORRIENTE[t] && !soloLaMarca(tokens, t); });
    if (!tokens.length) return respuesta("otros", null, "baja", "sin_comercio");
    if (personaConOficio(tokens, s)) { var rp = respuesta("otros", null, "alta", "nombre_de_persona"); rp.manda = true; return rp; }
    // REST, RTE y RTTE son abreviaturas de restaurante: con ellas delante sí es bares.
    if (DUDA_BARES.test(s)) {
      var rd = respuesta("otros", null, "baja", "casa_o_rincon"); rd.sugerencia = "bares"; rd.manda = true; return rd;
    }
    // Con MCC, primero solo las marcas; el MCC va antes que las palabras.
    var conMcc = o.mcc != null && !!MCC[String(o.mcc)];
    var r = porCoincidencia(tokens, o.sinPalabras === true || conMcc);
    if (r && r.categoria === "otros") return r;
    if (!r && conMcc) return respuesta(MCC[String(o.mcc)], "mcc:" + o.mcc, "media", "mcc:" + o.mcc);
    if (!r && o.sinPalabras === true) return respuesta("otros", null, "baja", "sin_categoria");
    if (!r && conMcc) r = porCoincidencia(tokens, false);
    if (!r) r = porPalabraCortada(tokens);
    if (r) return debilSiCorriente(r);
    return respuesta("otros", null, "baja", "sin_categoria");
  }
  /* Si en el nombre había una marca-palabra corriente junto a otras palabras, la palabra de negocio
     que quede solo completa «otros»: no pasa por delante de las listas de siempre (cuarta tanda). */
  function debilSiCorriente(r) {
    if (marcaCorrienteAparte && r && r.segura && !/^marca:/.test(r.motivo || "")) r.segura = false;
    return r;
  }

  /* La respuesta segura pasa por el mismo afinado de altas que lo de siempre (taxi, peajes, belleza,
     vivienda, suscripciones…). Vive aquí, fuera del index, por el presupuesto. En la app la función
     es global; el servidor la registra al cargarse. */
  function clasificarAfinado(nombre, o) {
    var r = clasificar(nombre, o), f = g.mobilityCategoryOfNewMerchant || g.FuvyAfinaAlta;
    if (r && r.segura && !r.manda && typeof r.categoria === "string" && r.categoria !== "otros" && typeof f === "function") {
      try { var c = f(nombre, r.categoria); if (typeof c === "string" && c) r.categoria = c; } catch (e) {}
    }
    return r;
  }
  g.FuvyCategoriasMotor = {
    clasificar: clasificarAfinado,
    listo: function () { return !!cat; },
    cargar: function (c) { cat = c; idx = null; }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);

/* Iconos de las tres subcategorias nuevas (punto 4): trazos de Tabler Icons (MIT,
   github.com/tabler/tabler-icons): shoe, pill y tools-kitchen-2. Van aqui, fuera del index, por el
   presupuesto de tamano. La app los pinta con el color de su categoria (currentColor). */
(function (g) {
  var D = {
    podologia: ["M4 6h5.426a1 1 0 0 1 .863 .496l1.064 1.823a3 3 0 0 0 1.896 1.407l4.677 1.114a4 4 0 0 1 3.074 3.89v2.27a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1v-10a1 1 0 0 1 1 -1", "M14 13l1 -2", "M8 18v-1a4 4 0 0 0 -4 -4h-1", "M10 12l1.5 -3"],
    parafarmacia: ["M4.5 12.5l8 -8a4.94 4.94 0 0 1 7 7l-8 8a4.94 4.94 0 0 1 -7 -7", "M8.5 8.5l7 7"],
    bares_tapas: ["M19 3v12h-5c-.023 -3.681 .184 -7.406 5 -12m0 12v6h-1v-3m-10 -14v17m-3 -17v3a3 3 0 1 0 6 0v-3"]
  };
  var color = { podologia: "#6FD6C9", parafarmacia: "#6FD6C9", bares_tapas: "#E6C36A" };
  g.FuvySubIcono = function (id) {
    var d = D[id], R = g.React;
    if (!d || !R) return null;
    return R.createElement("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, style: { color: color[id], marginRight: 4, verticalAlign: "-2px" } },
      d.map(function (p, i) { return R.createElement("path", { key: i, d: p }); }));
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
/* Sinonimos de busqueda de las tres subcategorias nuevas (es, en, ca), fuera del index. */
globalThis.FUVY_SUB_SINONIMOS = { es: { podologia: "podologo podologa", parafarmacia: "parafarmacia", bares_tapas: "tapas pintxos" }, en: { podologia: "podiatrist podiatry chiropodist", parafarmacia: "parapharmacy", bares_tapas: "tapas" }, ca: { podologia: "podoleg podologa", parafarmacia: "parafarmacia", bares_tapas: "tapes pintxos" } };
/* Subcategorías nuevas y su pareja (SUB_PAREJA, en 00-core.js). La marca «~»+clave y «#»+id dicen
   cuál es de verdad; solo vale si en la clave del gasto sigue la pareja. */
(function (g) {
  g.FuvySubLee = function (m, k, cat, v, id) {
    var P = g.SUB_PAREJA || {}, n = m["~" + k] || (id && m["#" + id]), p = n && P[n];
    return p === cat + "/" + v ? n : null;
  };
  g.FuvySubMuda = function (out, m, old, next, k, v, nv) {
    var P = g.SUB_PAREJA || {}, n = m["~" + k] || (old.id && m["#" + old.id]), p = n && P[n];
    delete out["~" + k];
    if (old.id) delete out["#" + old.id];
    if (nv && p === old.category + "/" + v && p.split("/")[0] === next.category) {
      out["~" + next.__k] = n;
      if (next.id) out["#" + next.id] = n;
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
(function (g) {
  g.FuvySubPon = function (map, e, sub, k) {
    var P = g.SUB_PAREJA || {}, nueva = sub != null && e && P[sub] && P[sub].split("/")[0] === e.category ? sub : null;
    var v = sub == null ? null : nueva ? P[nueva].split("/")[1] : resolveSub(e && e.category, sub);
    if (sub != null && !v) return map;
    var out = Object.assign({}, map || {});
    if (v) out[k] = v; else delete out[k];
    if (nueva) out["~" + k] = nueva; else delete out["~" + k];
    if (nueva && e.id) out["#" + e.id] = nueva; else if (e && e.id && !nueva) delete out["#" + e.id];
    return out;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);

globalThis.SUB_PAREJA={podologia:"salud/medico",parafarmacia:"salud/farmacia",bares_tapas:"bares/restaurante"};
/* Cargo de tarjeta de una gasolinera a secas (REPSOL, CEPSA, SHELL, BP, GALP) con un MCC que no es de
   combustible ni de taxi (5411, 5812…): sigue como antes, en transporte. Sin MCC, o con MCC de
   combustible, es gasolina. Se envuelve categoryOfBankTx desde aquí, fuera del index, por el
   presupuesto de tamaño; si el motor no se carga, todo sigue como antes. */
(function (g) {
  var orig = g.categoryOfBankTx;
  if (typeof orig !== "function" || orig.fuvyEnvuelta) return;
  /* Lo enseñado para un texto: clave exacta y, si no, lo aprendido por variante, con la misma base
     que comercioBase / aprendidoPorBase (00-core.js). Se replica aquí, sin depender de src/: el
     servidor no define esas funciones. Devuelve la categoría enseñada («otros» y las neutras
     incluidas) o null si no hay nada o dos variantes chocan. */
  var GEN_E = {}, SOC_E = { sa: 1, sl: 1, slu: 1, sau: 1, sll: 1, slp: 1, scp: 1, sccl: 1, cb: 1, ltd: 1, inc: 1, gmbh: 1, bv: 1, srl: 1 };
  ("compra compras pago pagos tarjeta tarj transferencia transf trf bizum recibo cargo abono ingreso traspaso nomina movimiento gasto operacion adeudo domiciliacion devolucion comision de del en la el con por para enviado recibido amzn amazon mktp marketplace paypal sumup izettle zettle taxi bar cafe cafeteria restaurante restaurant tienda botiga parking aparcamiento farmacia fcia gasolinera supermercado estanco kiosko quiosco panaderia peluqueria hotel cuota prestamo factura pedido").split(" ").forEach(function (w) { GEN_E[w] = 1; });
  function claveE(m) { return typeof catKey === "function" ? catKey(m) : String(m || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(); }
  function baseE(m) {
    var w = claveE(m).replace(/[^a-z0-9]+/g, " ").split(" ").filter(function (x) { return x.length > 1 && !/\d/.test(x) && !SOC_E[x]; });
    return w.some(function (x) { return x.length >= 3 && !GEN_E[x]; }) ? w.join(" ") : "";
  }
  function ensenadoE(merchant) {
    if (typeof USER_OVERRIDES === "undefined" || !USER_OVERRIDES || typeof USER_OVERRIDES !== "object") return null;
    var ov = USER_OVERRIDES, ex = ov[claveE(merchant)];
    if (typeof ex === "string" && ex) return ex;
    var b = baseE(merchant);
    if (!b) return null;
    var hallado = null;
    for (var kk in ov) {
      if (!Object.prototype.hasOwnProperty.call(ov, kk) || baseE(kk) !== b) continue;
      var v = ov[kk];
      if (typeof v !== "string" || !v) continue;
      if (hallado && hallado !== v) return null;
      hallado = hallado || v;
    }
    return hallado;
  }
  var envuelta = function (tx) {
    var cat = orig(tx);
    try {
      var m = (tx && tx.merchant) || "";
      var k = typeof catKey === "function" ? catKey(m) : String(m).toLowerCase().trim();
      var ov = ensenadoE(m);
      if (cat === "gasolina" && tx && tx.card && tx.mcc && /^(repsol|cepsa|shell|bp|galp)$/.test(k) && !ov) {
        var mcc = String(tx.mcc), mov = /^(5541|5542|4121)$/.test(mcc), nota = String(tx.concept || "");
        // Antes, con MCC de combustible o taxi, un concepto con finalidad reconocida mandaba.
        if (mov && nota && typeof categoryOfNewMerchant === "function" && !/transfer|bizum|recibo|alquiler|n[oó]mina|devoluci|refund/i.test(nota)) {
          var cn = categoryOfNewMerchant(nota), nk = typeof catKey === "function" ? catKey(nota) : nota.toLowerCase();
          var nov = ensenadoE(nota);
          var novExacto = typeof USER_OVERRIDES !== "undefined" && USER_OVERRIDES[nk];
          // «otros» enseñado solo vuelve si es la clave exacta, como en la base: por variante, la base
          // no lo devuelve desde el concepto.
          if (novExacto === "otros") return "otros";
          // Lo enseñado como gasolina, exacto o por variante, manda sobre el MCC de taxi.
          if (nov === "gasolina" && cn === "gasolina") return cn;
          if (cn !== "otros" && !(cn === "transporte" && /^(repsol|cepsa|shell|bp|galp)$/.test(nk) && !nov) && cn !== "gasolina") return cn;
        }
        if (mcc === "4121") return "taxi";
        // «BP» a secas: en la base el nombre no daba transporte, y con otro MCC mandaba el MCC
        // (5411 super, 5462 pan, 5812-5814 bares) o quedaba en «otros».
        if (!mov && k === "bp") return mcc === "5411" ? "super" : mcc === "5462" ? "pan" : /^(5812|5813|5814)$/.test(mcc) ? "bares" : "otros";
        if (!mov) return "transporte";
      }
    } catch (e) {}
    return cat;
  };
  envuelta.fuvyEnvuelta = true;
  g.categoryOfBankTx = envuelta;
})(typeof globalThis !== "undefined" ? globalThis : this);

/* LO ENSEÑADO EN EL AVISO DEL MÓVIL (cuarta tanda, 28/12/2026). El servidor guardaba la categoría
   sin conocer lo que el usuario enseñó, y si guardaba algo distinto de «otros» la app lo enseñaba
   tal cual. Misma regla que `categoryOfNewMerchant` para lo enseñado: clave exacta y, si no, lo
   aprendido por variante (`comercioBase` / `aprendidoPorBase`), «otros» incluido. Devuelve null si
   no hay nada enseñado o es una categoría neutra. */
(function (g) {
  var GENERICA = {}, SOCIEDAD = { sa: 1, sl: 1, slu: 1, sau: 1, sll: 1, slp: 1, scp: 1, sccl: 1, cb: 1, ltd: 1, inc: 1, gmbh: 1, bv: 1, srl: 1 };
  ("compra compras pago pagos tarjeta tarj transferencia transf trf bizum recibo cargo abono ingreso traspaso nomina movimiento gasto operacion adeudo domiciliacion devolucion comision de del en la el con por para enviado recibido amzn amazon mktp marketplace paypal sumup izettle zettle taxi bar cafe cafeteria restaurante restaurant tienda botiga parking aparcamiento farmacia fcia gasolinera supermercado estanco kiosko quiosco panaderia peluqueria hotel cuota prestamo factura pedido").split(" ").forEach(function (w) { GENERICA[w] = 1; });
  var NEUTRA = { inversion: 1, traspaso: 1, deudas: 1, hogar_aporte: 1 };
  function clave(m) { return String(m || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(); }
  function base(m) {
    var w = clave(m).replace(/[^a-z0-9]+/g, " ").split(" ").filter(function (x) { return x.length > 1 && !/\d/.test(x) && !SOCIEDAD[x]; });
    return w.some(function (x) { return x.length >= 3 && !GENERICA[x]; }) ? w.join(" ") : "";
  }
  g.FuvyLoEnsenado = function (ov, merchant) {
    if (!ov || typeof ov !== "object") return null;
    var ex = Object.prototype.hasOwnProperty.call(ov, clave(merchant)) ? ov[clave(merchant)] : null;
    if (typeof ex === "string" && ex && !NEUTRA[ex]) return ex;
    var b = base(merchant);
    if (!b) return null;
    var hallado = null, choca = false;
    for (var k in ov) {
      if (!Object.prototype.hasOwnProperty.call(ov, k) || base(k) !== b) continue;
      var v = ov[k];
      if (typeof v !== "string" || !v) continue;
      if (hallado && hallado !== v) choca = true;
      hallado = hallado || v;
    }
    return hallado && !choca && !NEUTRA[hallado] ? hallado : null;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
