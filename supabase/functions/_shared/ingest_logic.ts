// Motor nuevo de categorías: misma fuente que la app (categorias_motor.js + categorias_catalogo.js).
// Lo cargan las Edge que clasifican (ingest, categorize) con un import estático, para que el despliegue
// lo incluya. Las pruebas de Node leen este fichero como data: URL y no pueden importar rutas relativas:
// allí, sin motor cargado, categorizar se queda con las reglas de siempre.
// Lógica pura de ingest (tests + edge function). Mantener alineado con KW en public/index.html.

// Mantener alineado con KW en src/modules/00-core.js (cliente). Orden importa
// (pan/cine antes que bares; padel DESPUÉS de bares; viajes antes que ocio; mascotas/energía antes que hogar).
//
// «bar» va SIN espacio detrás (2026-08-06). Con `"bar "` sólo picaban los nombres que siguen con
// algo («BAR PEPE»), y los que ACABAN en bar —«1331 BAR», «SNACK BAR», «LA BOMBETA BAR»— caían en
// «otros»; «SPORTS BAR» era aún peor, se iba a ocio por "sport". Es el bar de su padre. Sin
// espacio son 3 letras, así que entra por el camino de `hit()` con límite de palabra, que es
// justo el que evita que «Barcelona» acabe en bares (bug Kinepolis 2026-07-17).
export const CATEGORIAS: Record<string, string[]> = {
  pan:        ["panaderia","pasteleria","pastisseria","fleca","forn de pa","forn ","obrador","croissant","boulangerie","bakery","granier","santagloria","santa gloria","panificadora","brioche","horno de pan","horno artesano","panaria","el forn","viena ","entpan","panetteria"],
  cine:       ["cinema","cine","cinesa","yelmo","kinepolis","odeon","mk2","renoir","multicines","entradas.com","atrapalo","ticketmaster","imax","cinemes","filmotech"],
  heladeria:  ["heladeria","gelateria","ice cream","llaollao","llao llao","ocool","frosti","haagen","ben & jerry","ben and jerry","grom ","amorino"],
  bares:      ["pizzeria","pizzería","restaurante","bar","cafe","cafeteria","mcdonald","burger","pizza","sushi","tapas","cerveceria","bodega","bocadillo","kebab","pollo","grill","braseria","taberna","comida","food","lunch","dinner","brunch","desayuno","telepizza","glovo","just eat","uber eats","kfc","five guys","fiveguys","goiko","tgb","taco bell","tacobell","domino","papa john","subway","starbucks","vips","foster","montadito","rodilla","pans &","pans ","wok ","ramen","poke","taco","churreria","churros","asador","brasa","marisqueria","mariscos","pub ","shawarma","doner","döner","nandos","popeyes","dunkin","donut","tim hortons","cien montaditos","la sureña","sureña","muerde la pasta","ginos","la tagliatella","tagliatella","udon","wagamama","honest greens","croqueteria","tortilleria","gastrobar","vermuteria","coctel","cocktail","vending","expendedor","deliveroo","too good to go","toogoodtogo","mcdonalds","burger king","hamburgues","cervecer","cerveseria","fosters hollywood","100 montaditos","comida a domicilio","lizarran","bocatta"],
  padel:      ["padel","pádel","playtomic","paddle","club de padel","club padel","pista padel","padel pro","world padel","premier padel","indoor padel"],
  super:      ["carniceria","carnicería","pescaderia","pescadería","charcuteria","carnisseria","peixateria","mercadona","lidl","aldi","carrefour","dia","bonpreu","bon preu","consum","eroski","spar","alcampo","simply","supermercado","market","fresco","verduleria","fruteria","hipercor","caprabo","condis","ahorramas","gadis","froiz","bm supermarket","family cash","supeco","costco","makro","amazon fresh","glovo market","bonarea","bon area","coviran","covirán","masymas","hiperdino","ametller origen","plusfresc","cash fresh","leclerc","sorli"],
  viajes:     ["booking","airbnb","hotel","hostal","hostel","apartament turistic","apartamento turistico","vueling","iberia","ryanair","easyjet","vuelos","vuelo ","aeropuerto","airport","expedia","trivago","kayak","edreams","rumbo","logitravel","civitatis","getyourguide","marriott","hilton","ibis ","nh hotel","melia","barcelo","ac hotel","travelodge","camping","ferry","balearia","crucero","cruise","turismo"],
  transporte: ["transport","renfe","fgc","tmb","metro","autobus","bus ","taxi","cabify","uber","gasolina","repsol","cepsa","shell","bp ","galp","autopista","peaje","tram","bicing","blablacar","flixbus","moove","bolt","ouigo","iryo","avlo","rodalies","emt ","alsa","avanza","ok mobility","sixt","hertz","europcar","ballenoil","carburante","gasoleo","diesel","recarga electr","free now","freenow","waylet","petronor","meroil","esclatoil","cooltra","zity","free2move","yego"],
  parking:    ["parking","parquimetro","parkimetro","parquímetro","aparcament","aparcamiento","saba","b:sm","bsm","empark","interparking","apk2","apk80","onepark","elparking","easypark","telpark","zona azul","zona verde","area verde","àrea verda","grua municipal","indigo parking"],
  coche:      ["taller","itv","lavado de coche","lavado coche","lavadero","autolavado","car wash","neumatico","neumatic","norauto","midas","feu vert","cambio de aceite","recambio","carglass"],
  /* AGUA / LUZ / GAS. Espejo EXACTO de `00-core.js` y en el MISMO orden: `agua` va primera para
     que lo específico gane a lo genérico, y las ambiguas (Naturgy/Endesa/…) caen en `luz`.
     El guardián `categorias-dual` saca las palabras de AQUÍ y exige que las dos partes
     clasifiquen igual, así que las dos listas se tocan a la vez o se pone rojo. */
  agua:       ["aigues de barcelona","aigües de barcelona","agbar","aqualia","sorea","canal de isabel","factura agua","factura aigua"],
  luz:        ["endesa","iberdrola","naturgy","repsol luz","holaluz","octopus energy","octopus ","totalenergies","total energies","factor energia","factor energía","lucera","pepeenergy","pepe energy","energia ","energía ","suministro electric","suministro eléctric","factura luz","tarifas luz","potencia contratada"],
  gas:        ["gas natural","factura gas","nedgia"],
  tasas:      ["gencat","generalitat","atc ","agencia tributaria","aeat","ajuntament","ayuntamiento","diputacio","diputación","dgt","multa","multa transit","sancion","sanción","tribut","impost","impuesto","tax agency","taxes","ibi","ivtm","basura","residus","residuos","canon agua","canon de l'aigua","tasa","taxa","registro mercantil","registro civil","notaria","notaría","gestoria","gestoría","procurador","abogado","lexnet","catastro","seguretat social","seguridad social","tgss","recaudacion","recaudación","zona bajas emisiones","zbe","hacienda","hisenda"],
  educacion:  ["universidad","universitat","uab ","upc ","upf ","ub ","uoc ","uned","campus","matricula","matrícula","academia","curso ","cursos","formacion","formación","master ","máster","mba ","udemy","coursera","domestika","linkedin learning","skillshare","colegio","escola","guarderia","guardería","autoescuela","autoescola","british council","openenglish"],
  gaming:     ["steam","instant gaming","instantgaming","instant-gaming","g2a","eneba","cdkeys","humble bundle","epic games","battle.net","vs gamers","versus gamers","playstation store","xbox store","nintendo eshop","nintendo e-shop"],
  ia:         ["anthropic","claude","claude.ai","openai","chatgpt","chat gpt","gpt-","cursor","midjourney","perplexity","github copilot"],
  ocio:       ["spotify","netflix","hbo","disney","playstation","xbox","nintendo","fnac","museo","teatro","concierto","decathlon","gym","gimnasio","sport","bolera","google one","google play","icloud","apple.com","youtube premium","prime video","amazon prime","twitch","crunchyroll","dazn","filmin","movistar plus","audible","deezer","tidal","dropbox","notion","canva","duolingo","atraccion","atracción","parque tematico","zoologic","zoológico","aquarium","aquari","escape room","ocio","basic fit","synergym","crossfit","portaventura","tibidabo","skyshowtime","vivagym","viva gym","altafit","anytime fitness","holmes place","go fit","gofit","dreamfit"],
  // Recibos DESPUÉS de ocio: «movistar plus» es streaming; el teléfono Movistar, no.
  recibos:    ["vodafone","yoigo","masmovil","mas movil","pepephone","jazztel","finetwork","simyo","lowi","parlem","digi espa","digi mobil","digi mov","movistar","orange es","orange espana","orange spain","orange fibra","orange movil","o2 es","o2 espa","telefonia","telefonica","fibra optica","factura movil","recibo movil","mapfre","allianz","axa ","axa.","pelayo","zurich","genesis seguro","direct seguros","mutua madrilena","linea directa","reale seguro","helvetia","alquiler","comunidad de prop","administracion de finca","adm fincas","cuota comunidad","prosegur","securitas direct","avatel","adamo","euskaltel","telecable","catalana occidente"],
  compras:    ["media markt","zara","mango","primark","stradivarius","bershka","pull &","el corte","amazon","amzn","aliexpress","pccomponentes","mediamarkt","worten","nike","adidas","foot locker","alehop","tiger","flying tiger","normal ","tedi","action","muy mucho","sostrene","kiabi","lefties","springfield","cortefiel","jd sports","sprinter","shein","temu","massimo","oysho","calzedonia","intimissimi","clas ohlson","veritas","douglas perfum","cofidis","papeleria","papelería","copisteria","libreria","druni","primor","sephora","perfumeria","uniqlo","h&m","bimba y lola"],
  salud:      ["farmacia","fcia","clinica","medico","dentista","hospital","optica","fisio","masaje","sanitas","adeslas","asisa","dkv","mutua","quiron","vitaldent","promofarma","dosfarma","laboratorio","analisis","urgencias"],
  pelu:       ["peluqueria","perruqueria","barberia","barber","estilis","hair","salon de belleza","nails","manicura","pedicura","lash","cejas","estetica","belleza","depilacion"],
  mascotas:   ["zooplus","kivet","tiendanimal","miscota","animalis","kiwoko","pienso","veterinario","veterinari","clinica veterinaria","peluqueria canina","royal canin","purina","mascota"],
  hogar:      ["ikea","leroy","bricomart","bauhaus","ferreteria","muebles","sofa","lampara","tintoreria","tintorería","lavanderia","lavandería","mrw","seur","correos","amazon locker","bricodepot","aki ","conforama","jysk","maisons du monde","kave home","bricor"],
  regalos:    ["regalo","flores","floristeria","perfumeria","sephora","douglas","interflora"],
  joyeria:    ["joyeria","joyeros","tiffany","cartier","swarovski","tous ","pandora"],
};

/* PALABRAS QUE SOLO VALEN ENTERAS. Espejo EXACTO de `KW_PALABRA` en `src/modules/00-core.js`;
   el guardián `categorias-dual` exige que las dos digan lo mismo. «barcelo» es la cadena de
   hoteles Barceló y casaba dentro de BARCELONA: «Aigües de Barcelona» salía como viaje, y él vive
   ahí. Medido con sus gastos reales de septiembre (2026-09-11). */
const KW_PALABRA: Record<string, number> = {
  "barcelo": 1,   // la cadena Barceló ⊂ BARCELONA
  "saba": 1,      // SABA aparcamientos ⊂ SABADELL — «Transferencia a banco Sabadell» → parking
  "zara": 1,      // Zara ⊂ ZARAGOZA
  "hospital": 1,  // hospital ⊂ HOSPITALET
  "midas": 1,     // Midas (talleres) como palabra entera
  "mango": 1,     // la tienda Mango ⊂ MANGOpay, la pasarela de Vinted (2026-09-12)
  // Revisión de dinero del 19/11: con espacio o apellido, sueltas casaban dentro de otra cosa.
  "go fit": 1,    // ⊂ dieGO FITó, santiaGO FITa: una transferencia a una persona salía como ocio
  "bon area": 1,  // ⊂ carBON AREA
  "leclerc": 1,   // ⊂ LECLERCq (un apellido)
};

/* PALABRAS QUE TIENEN QUE EMPEZAR PALABRA. Espejo EXACTO de `KW_INICIO` en `00-core.js`.
   No es lo mismo que `KW_PALABRA`: aquellas son PREFIJOS (BARCELOna) y piden límite por los dos
   lados; estas son SUFIJOS o infijos (aPOLLOn, tranSPORTe) y les basta con límite por DELANTE.
   Pedirles los dos lados dejaría de reconocer los plurales («POLLOS ASADOS»).
   Cada una sale de un movimiento real suyo, medido el 2026-09-12 sobre 237 comercios. */
const KW_INICIO: Record<string, number> = {
  "sport": 1,     // ⊂ tranSPORTe — «Transporte publico» caía en ocio
  "ramen": 1,     // ⊂ bressolgRAMENet
  "pollo": 1,     // ⊂ aPOLLOn
};

export function norm(s: string): string {
  return (s || "").toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

/**
 * Dónde EMPIEZA el nombre del comercio dentro del texto de la noti: justo detrás del « en » de la
 * frase («Has gastado 12,50 € en Mercadona»). Con `\b` delante para que no lo dispare el final de
 * OTRA palabra — sin él, «Orden ejecutada en Apple» partía por el «en» de «ordEN» y el comercio
 * salía siendo «ejecutada en Apple».
 */
// «at» es el « en » de las notis en inglés («You spent 9,90 € at BAR STOP»): sin él el comercio
// se escaneaba como frase y «BAR STOP» se tiraba por «stop» (28/11/2026).
const TRAS_EN = /\b(?:en|at)\s+(.+)$/i;
// En catalán la compra va «a» la tienda («Has gastat 6,40 € a Caprabo», i305-tr F5, 18/12/2026) y
// sin esto el comercio salía «Trade Republic». Solo detrás de un verbo de compra y de un importe:
// «a» suelto también abre el destinatario de un bizum («Has fet un Bizum de 5,00 € a Anna»).
const TRAS_A_CA = /\b(?:has gastat|has pagat|vas gastar|vas pagar)\b[^€]*?\d\s*€\s+a\s+(.+)$/i;
function trasComercio(s: string): RegExpMatchArray | null {
  return s.match(TRAS_EN) || s.match(TRAS_A_CA);
}
function sinComercio(s: string): string {
  if (TRAS_EN.test(s)) return s.replace(TRAS_EN, "en");
  const m = s.match(TRAS_A_CA);
  return m ? s.slice(0, s.length - m[1].length) : s;
}
// La coletilla de ESTADO que TR pega detrás del nombre (i305-tr F4): «… en Ikea pendiente de
// confirmación» guardaba ese comercio entero, que no casa ni con el banco ni con su alias. Solo al
// final y separada, para que «BAR PENDIENTE» siga siendo un bar.
const COLETILLA_ESTADO = /[\s,;:(\-–]+(?:pendiente de confirmaci[oó]n|pendent de confirmaci[oó]|pending confirmation)\)?\.?$/iu;
// El IMPORTE que TR pega detrás del nombre tampoco lo es (verificador i305, 18/12/2026):
// «Confirmación de pago en MERCADONA 12,40 €» guardaba «MERCADONA 12,40 €», que no casa con el
// «MERCADONA» de Wallet ni del banco y deja el pago repetido. Solo con la moneda pegada al número:
// sin ella un código («BAR 1801086») o un «KM 12,5» son parte del nombre.
const IMPORTE_COLA = /[\s,;:(\-–]+(?:€\s*\d[\d.,]*|\d[\d.,]*\s*(?:€|eur(?:os?)?\b)|eur\s+\d[\d.,]*)\)?\.?$/iu;

// Epoch SOLO si son todo dígitos. Antes `parseInt` leía «2026-12-03T10:00…» como 2026 ms (1970):
// los Atajos de iPhone mandan fecha ISO (2026-12-06). Android manda epoch ms y no cambia.
// Basura o vacío: la hora de llegada, como siempre.
export function parseFecha(t: string): string {
  const s = String(t ?? "").trim();
  const n = /^\d+$/.test(s) ? parseInt(s, 10) : NaN;
  const d = !isNaN(n) && n > 0 ? new Date(n) : new Date(s);
  // Fuera de 2000-2100 no es la hora de un aviso (segundos por milisegundos, o un año que Postgres
  // no admite y tumbaba el INSERT): vale lo mismo que una fecha ilegible.
  const anyo = d.getUTCFullYear();
  return anyo >= 2000 && anyo <= 2100 ? d.toISOString() : new Date().toISOString();
}

/**
 * Deja el texto de la noti en condiciones de guardarse (2026-08-06).
 *
 * El nombre que manda la red de tarjetas sale del datáfono y NO siempre es texto limpio: llega
 * con basura de codificación en medio. En una compra real de Splau el comercio venía como
 * «10638 CORNELLAÂ▯ SPLAU SC» — una «Â» y un carácter invisible donde iba la «à» de Cornellà.
 * Eso ensucia el histórico, y si el carácter que cuela es un NUL (`\u0000`) **Postgres rechaza el
 * INSERT entero**: el gasto no se apunta y lo único que queda es un error en el panel de admin.
 *
 * Fuera, pues: controles C0/C1, marcas de dirección y anchos-cero, y los espacios repetidos que
 * dejan al quitarlos.
 */
export function limpiarTexto(s: string): string {
  // MOJIBAKE (bytes reales de su móvil, `dumpsys notification --noredact`, 2026-08-06): el título
  // era `10638 CORNELLA` + U+00C2 + U+009F + ` SPLAU SC`. Es UTF-8 (C2 9F) leído como Latin-1, o
  // sea UN carácter partido en dos. Quitando solo el control quedaba «CORNELLAÂ SPLAU SC», con la
  // Â huérfana en mitad del nombre y para siempre en el histórico: la pareja se sustituye ENTERA
  // por UN ESPACIO, no por nada: cuando lo partido era un espacio duro (C2 A0) quitarlo del todo
  // pegaba las palabras («CAFEÂ CENTRAL» → «CAFECENTRAL»). Rango 0x80-0xA0 = lo que deja C2 xx.
  return String(s || "")
    .replace(/Â./g, (m) => { const c = m.codePointAt(1) || 0; return c >= 0x80 && c <= 0xa0 ? " " : m; })
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isAtmWithdrawal(comercio: string): boolean {
  const c = norm(comercio);
  // Lo que el banco cobra por sacar dinero es un gasto, no la retirada: igual que en `00-core.js` (26/12/2026).
  if (!c || /^comis/.test(c)) return false;
  if (c.includes("cajero")) return true;
  if (c.includes("cash withdrawal") || c.includes("cashwithdrawal")) return true;
  if (c.includes("retirada de efectivo")) return true;
  if (c.includes("reintegro")) return true;
  if (c.includes("retrait") && c.includes("espece")) return true;
  if (/\batm\b/.test(c)) return true;
  return false;
}
// Espejo de altas nuevas del cliente: no modifica ninguna fila ni migra el histórico.
// Espejo EXACTO de `categoriaNuevaDeAlta` en `00-core.js` (#794): ropa, seguros, deporte y comisiones solo en altas.
function categoriaNuevaDeAlta(c: string, cat: string): string | null {
  /* TRES QUE YA SALÍAN MAL (taxonomía 06/12): una palabra corta de otra lista casaba dentro del
     nombre. PokerStars ⊂ «poke» (bares), Grimaldi ⊂ «aldi» (súper), BiciMAD ⊂ «cima» (salud). Solo
     altas: en `KW` cambiarían lo ya guardado. */
  if(cat==="super" && /\bgrimaldi\b/.test(c)) return "viajes";
  if((cat==="salud"||cat==="otros") && /\bbicimad\b/.test(c)) return "transporte";
  /* Juego ANTES que nada: «sportium» empieza por «sport» (ocio) y «pokerstars» por «poke» (bares). */
  /* «JUEGOS ONCE» casa «gos » (perro en catalán, mascotas) en la app. */
  if((cat==="otros"||cat==="bares"||cat==="ocio"||cat==="compras"||cat==="tasas"||cat==="mascotas") &&
    /\b(loterias?|loteria nacional|selae|la primitiva|bonoloto|euromillones?|tulotero|juegos ?once|cupon (?:de la )?once|bet365|codere|sportium|bwin|luckia|william hill|betfair|kirolbet|retabet|marathonbet|casinos?|bingo|pokerstars|casumo)\b/.test(c)) return "juego";
  if((cat==="otros"||cat==="recibos"||cat==="tasas") && !/\bobreras\b/.test(c) &&
    /\b(comision(?:es)?|comissio(?:ns)?|commissions?|cuota (?:de )?mantenimiento|mantenimiento (?:de )?(?:la )?(?:cuenta|tarjeta)|quota (?:de )?manteniment|cuota (?:anual )?(?:de )?tarjeta|descubierto|bank fees?|card fees?|account fees?|monthly fees?)\b/.test(c)) return "comisiones";
  if((cat==="recibos"||cat==="otros") &&
    /\b(seguros?|segur|asegurador[a-z]*|poliza|polissa|mapfre|allianz|axa|pelayo|zurich|genesis|direct seguros|mutua madrilena|linea directa|reale|helvetia|catalana occidente|generali|santalucia|santa lucia|verti|insurance)\b/.test(c)) return "seguros";
  if((cat==="ocio"||cat==="compras"||cat==="otros") &&
    /\b(gym|gimnasio|gimnas|fitness|basic ?fit|synergym|crossfit|vivagym|viva gym|altafit|holmes place|go ?fit|dreamfit|mcfit|decathlon|sprinter|polideportivo|poliesportiu|club deportivo|club esportiu|piscina municipal|yoga|pilates)\b/.test(c)) return "deporte";
  // Benetton y las otras marcas de ropa de la lista: caían en «otros» (#1107).
  if((cat==="compras"||cat==="otros") && !/\bzara home\b/.test(c) &&
    /\b(zara|mango|primark|stradivarius|bershka|pull ?& ?bear|pull and bear|lefties|kiabi|springfield|cortefiel|massimo dutti|oysho|uniqlo|desigual|h ?& ?m|c ?& ?a|deichmann|skechers|foot locker|calzedonia|intimissimi|tezenis|womens? ?secret|benetton|sisley|pepe jeans|tommy hilfiger|jack ?& ?jones|sfera|celio|pimkie|zapateria|sabateria|zapatos|calzado|ropa|roba|boutique|clothing|shoes)\b/.test(c)) return "ropa";
  // «Clínica veterinaria» caía en Salud por «clinica» (salud va antes que mascotas en KW).
  if((cat==="salud"||cat==="otros"||cat==="compras") && /\b(veterinari[a-z]*|vet)\b/.test(c)) return "mascotas";
  /* BELLEZA (#1105): antes de las demás, que no casan estas palabras. */
  // «Nails Bar» no es un bar: la palabra corta de Bares ganaba a la de uñas.
  if(cat==="bares" && /\b(nails?|brows?|lash|manicura|pedicura|wax) bar\b/.test(c)) return "belleza";
  if((cat==="pelu"||cat==="compras"||cat==="regalos"||cat==="salud"||cat==="otros") && !/\b(peluquer[a-z]*|perruquer[a-z]*|barber[a-z]*|hair)\b/.test(c) &&
    /\b(estetica|belleza|beauty|nails|manicura|pedicura|lash|cejas|depilacion|depilacio|sephora|douglas|primor|perfumerias?|spa|masajes?|wax(?:ing)?)\b/.test(c)) return "belleza";
  /* LAS OCHO DE LA TAXONOMÍA (06/12, «todas y más»). Mismo trato que las de #794: solo altas, y cada
     una solo desde la que hoy se lleva ese gasto. Préstamos no es categoría: cuelga de Deudas. */
  if((cat==="recibos"||cat==="otros") &&
    /\b(movistar|vodafone|orange (?:es|espana|spain|fibra|movil)|yoigo|simyo|lowi|digi (?:mobil|espa|mov)[a-z]*|pepephone|lebara|lycamobile|o2 (?:es|espa)[a-z]*|jazztel|masmovil|mas movil|finetwork|avatel|adamo|parlem|euskaltel|telecable|virgin telco|fibra optica|telefono fijo|telefonia|linia fixa)\b/.test(c)) return "telefonia";
  if((cat==="recibos"||cat==="otros"||cat==="compras") &&
    /\b(alquiler (?:de )?(?:la )?(?:vivienda|piso|casa|habitacion)|lloguer (?:del? )?(?:pis|habitatge)|fianza alquiler|hipotecas?|prestamo hipotecario|mortgage|rent payment|comunidad (?:de )?(?:prop[a-z]*|vecinos)|cuota comunidad|comunitat (?:de )?(?:propietaris|veins)|administracion de fincas|administrador de fincas|derrama|trastero|guardamuebles|bluespace|homebox|idealista|fotocasa|habitaclia)\b/.test(c)) return "vivienda";
  /* FERIA (#860, 07/12: «faltan Feria»). La caseta, la tómbola o los cacharritos llegaban a Otros. */
  if((cat==="otros"||cat==="compras") &&
    /\b(ferias?|fira|fires|recinto ferial|real de la feria|atracciones de feria|tombola|autos de choque)\b/.test(c)) return "ocio";
  if((cat==="ocio"||cat==="compras"||cat==="otros"||cat==="recibos") &&
    /\b(netflix|hbo|hbo max|max\.com|disneyplus|disney plus|prime video|amazon prime|filmin|movistar plus|skyshowtime|atresplayer|mitele plus|apple tv|spotify|apple music|youtube (?:music|premium)|deezer|tidal|audible|storytel|kindle unlimited|icloud|google one|dropbox|onedrive|microsoft 365|office 365|adobe|notion|canva|duolingo|1password|nordvpn|real[- ]?debrid|alldebrid|premiumize|crunchyroll|kiosko y mas|zinio|nytimes|dazn|laliga tv|movistar laliga|nba league pass)\b|\bdisney\+/.test(c)) return "suscripciones";
  if((cat==="otros"||cat==="compras") &&
    /\b(estanco|estanc|expendeduria|tabacos?|tabac|tabacs|tabaqueria|vape|vapeo|vaper|vapers|iqos|smokers)\b/.test(c)) return "tabaco";
  if((cat==="educacion"||cat==="compras"||cat==="otros"||cat==="ocio") && !/\b(canin[ao]s?|perros?|gossos?)\b/.test(c) &&
    /\b(guarderias?|escola bressol|escoles bressol|escuela infantil|llar d.?infants|kindergarten|nursery|comedor escolar|menjador escolar|ampa|extraescolar(?:es|s)?|casal d.?estiu|campamentos?|colonias|summer camp|kids ?& ?us|juguettos|toys ?r ?us|imaginarium|toy planet|jugueteria|joguineria|lego store|prenatal|chicco|bebitus|tuc tuc|okaidi|panales|canguro|cangur|babysitter|nanny|sitly)\b/.test(c)) return "hijos";
  if((cat==="otros"||cat==="recibos"||cat==="compras"||cat==="ocio") &&
    /\b(cruz roja|creu roja|caritas|unicef|acnur|medicos sin fronteras|metges sense fronteres|msf|oxfam|intermon|save the children|greenpeace|aldeas infantiles|manos unidas|wwf|amnistia internacional|aecc|donativos?|donacion|donacio|parroquia|diocesis|xtantos|patreon|verkami|goteo|gofundme|ko-fi|kickstarter)\b/.test(c)) return "donaciones";
  if((cat==="tasas"||cat==="otros"||cat==="compras"||cat==="educacion"||cat==="recibos") &&
    /\b(cuota (?:de )?autonomos?|autonomos|autonoms|tgss reta|cuota reta|reta autonomos|regimen especial (?:de )?trabajadores autonomos|coworking|wework|talent garden|regus|utopicus|taxdown|quipu|holded|infoautonomos|cuota colegial|colegio oficial|ilustre colegio)\b/.test(c)) return "autonomo";
  return null;
}
function mobilityCategoryOfNewMerchant(comercio: string, cat: string): string {
  const c = norm(comercio);
  const nueva = categoriaNuevaDeAlta(c, cat);
  if (nueva) return nueva;
  // Una sanción explícita gana al lugar; apps, administraciones y autopistas sin detalle
  // conservan su categoría anterior. No se aplica a filas guardadas ni a migraciones.
  if (cat === "transporte" || cat === "otros" || cat === "tasas" || cat === "parking") {
    if (/\bmult[ae]s?\b|\bsancio(?:n)? (?:de )?(?:trafico|transit)\b|\b(?:traffic|parking) fines?\b/.test(c)) return "multas";
    if (/\bzona (?:azul|blava)\b|\bestacionamiento regulado\b|\baparcament regulat\b/.test(c)) return "zona_azul";
    if (/\bpeajes?\b|\bpeatges?\b|\btoll (?:road|payment)\b/.test(c)) return "peajes";
  }
  if (cat !== "transporte" && cat !== "otros") return cat;
  if (/\buber[^a-z0-9]*eats\b/.test(c)) return "bares";
  if (/\b(recarga|recarrega|carga|carrega)\b.*electric|electric.*\b(recarga|recarrega|carga|carrega)\b|\bev charging\b|\bcharging station\b/.test(c)) return "transporte";
  if (/\brepsol\b/.test(c)) {
    if (/\bluz\b|electric|energia/.test(c)) return "luz";
    if (/\bgas natural\b|\bfactura gas\b/.test(c)) return "gas";
  }
  if (/\b(gasolina|gasolinera|gasoleo|carburante|fuel|petrol|benzina|ballenoil|plenergy|petrocat|petronor|meroil|esclatoil)\b|\bestacion de servicio\b|\bcarrefour gas\b|\b(repsol|cepsa|shell|bp|galp)\b.*\bdiesel\b/.test(c)) return "gasolina";
  if (/\b(taxi|cabify|uber|moove|bolt|free ?now|ambitus)\b/.test(c)) return "taxi";
  return cat;
}
export function categorizar(comercio: string): string {
  const c = norm(comercio);
  if (isAtmWithdrawal(comercio)) return "traspaso";
  // Keywords cortas con límite de palabra (mismo criterio que el cliente: «bar» ≠ Barcelona).
  // Y las de KW_PALABRA, que pasan por el mismo camino aunque sean largas: «barcelo» es la cadena
  // de hoteles Barceló y casaba dentro de BARCELONA, así que «Aigües de Barcelona» salía como
  // viaje. Medido con sus gastos de septiembre. ⚠ La lista es la MISMA que en `00-core.js`, y el
  // guardián `categorias-dual` exige que digan lo mismo.
  const hit = (hay: string, needle: string) => {
    if (needle.length >= 4 && !KW_PALABRA[needle] && !KW_INICIO[needle]) return hay.includes(needle);
    const soloInicio = !!KW_INICIO[needle];   // le basta con EMPEZAR palabra: así «pollos» sigue casando
    let i = 0;
    while ((i = hay.indexOf(needle, i)) !== -1) {
      const before = i === 0 || /[^a-z0-9]/.test(hay.charAt(i - 1));
      const after = i + needle.length >= hay.length || /[^a-z0-9]/.test(hay.charAt(i + needle.length));
      if (before && (soloInicio || after)) return true;
      i++;
    }
    return false;
  };
  // El NOMBRE de una cadena no manda sobre el resto del texto; espejo EXACTO de las tres reglas de
  // `autoCategoryKw` en `00-core.js` (19/11): el surtidor de un súper es gasolina, su aparcamiento
  // sigue buscando en las listas de después, y «Adamo Telecom Iberia» no es la aerolínea.
  for (const [cat, kws] of Object.entries(CATEGORIAS)) {
    if (!kws.some((kw) => hit(c, kw))) continue;
    if (cat === "super") {
      if (/\b(gasolinera|gasoleo|carburante)\b|\bestacion de servicio\b|\bcarrefour gas\b/.test(c)) return "gasolina";
      if (/\b(parking|aparcamiento|aparcament)\b/.test(c)) continue;
    }
    if (cat === "viajes" && /\btelecom\b/.test(c)) continue;
    return categoriaMotorAlta(comercio, cat);
  }
  return categoriaMotorAlta(comercio, "otros");
}
// Espejo de `categoryOfNewMerchant` (segunda tanda): la respuesta segura del motor va antes que las
// listas viejas; si no la hay, lo de siempre, y el motor solo completa «otros».
function categoriaMotorAlta(comercio: string, cat: string): string {
  const M = (globalThis as unknown as { FuvyCategoriasMotor?: { listo(): boolean; clasificar(n: string): { categoria: string; segura?: boolean; manda?: boolean } } }).FuvyCategoriasMotor;
  if (M && M.listo()) {
    const r = M.clasificar(comercio);
    if (r && r.manda) return "otros";
    if (r && r.segura && r.categoria && !["bizum", "traspaso", "inversion", "ingreso", "deudas"].includes(r.categoria)) return mobilityCategoryOfNewMerchant(comercio, r.categoria);
  }
  const alta = mobilityCategoryOfNewMerchant(comercio, cat);
  return alta === "otros" ? categoriaMotorNuevo(comercio) : alta;
}
// Espejo de `categoriaMotorNuevo` en `00-core.js`: solo completa «otros».
function categoriaMotorNuevo(comercio: string): string {
  const M = (globalThis as unknown as { FuvyCategoriasMotor?: { listo(): boolean; clasificar(n: string): { categoria: string } } }).FuvyCategoriasMotor;
  if (!M || !M.listo()) return "otros";
  const c = M.clasificar(comercio).categoria;
  return c && c !== "bizum" && c !== "traspaso" && c !== "inversion" && c !== "ingreso" && c !== "deudas" ? c : "otros";
}

export type Tipo = "gasto" | "gasto_nocard" | "ingreso" | "inversion" | "ignorado";

/* EL ROUND UP Y EL SAVEBACK DE TRADE REPUBLIC SE APUNTAN (petición suya, 16/11/2026: «¡Has ahorrado e
   invertido 12,96 € en Round up!»). Hasta hoy eran ruido y se tiraban: el dinero acababa en el fondo y la
   app solo lo veía días después, como un «Movimiento» sin nombre del banco. Ahora entran en Inversión con
   un nombre FIJO —«Round up» o «Saveback»—, que es lo que la app lee para saber a qué posición va cada
   uno y para emparejarlo con lo que luego traiga el banco (el nombre va también en `ob_name`, así que
   renombrar la fila no le quita lo que es).
   Solo lo YA invertido, y con la forma que usa TR («¡Has ahorrado e invertido 12,96 € en Round up!»,
   título «Round up Invertido»). Ante la duda NO es recompensa (revisión de dinero 236, P2-C): un aviso
   de lo que se invertirá, uno cancelado o fallido, o un «cashback» que va al efectivo apuntados aquí
   restarían o sumarían dinero que no se ha movido, y cuando llegara el de verdad contaría dos veces.
   Por eso: el nombre del producto («Round up»/«redondeo», «Saveback» — «cashback» NO), el verbo
   INVERTIR en pasado (ni «recibido» ni «ahorrado» bastan solos), ningún futuro o gerundio, ninguna
   negación y nada que suene a compra («compra de», «pago de»…: esa compra es un gasto y se pierde).
   Aquí se mira la frase ENTERA: «Round up» va justo detrás del « en », donde en una compra iría el
   comercio. */
export type Recompensa = "roundup" | "saveback";
export const NOMBRE_RECOMPENSA: Record<Recompensa, string> = { roundup: "Round up", saveback: "Saveback" };
const RE_ROUNDUP = /\b(round[\s-]?ups?|redondeos?|arrodoniments?)\b/;
const RE_SAVEBACK = /\bsaveback\b/;
const RE_INVERTIDO = /\b(invertid[oa]s?|invertit|invertits|invested)\b/;
const RE_FUTURO = /\b(se invertir[aá]n?|invertiremos|s'invertir[aà]n?|invertira|invertiran|will be invested|will invest|we'?ll invest|is being invested|are being invested|being invested|going to be invested|to be invested|pending|pendiente|pendent|en curso|programad[oa]|recibiras|rebras|you will)\b/;
const RE_NEGADO = /\b(no se ha|no se han|no ha sido|no han sido|no s'ha|no s'han|not invested|not been invested|wasn't|was not|could not|couldn't|cancelad[oa]s?|cancel·lat|cancelled|canceled|fallid[oa]|failed|rechazad[oa]|rejected|insuficiente|insufficient|error)\b/;
const RE_COMPRA = /\b(compra de|compra en|pago de|pago en|pagament de|payment of|purchase|has gastado|has pagado|you spent|you paid|has gastat|has pagat)\b/;
export function recompensaTR(texto: string, titulo: string): Recompensa | null {
  const t = norm(limpiarTexto(titulo + " " + texto));
  if (!RE_INVERTIDO.test(t) || RE_FUTURO.test(t) || RE_NEGADO.test(t) || RE_COMPRA.test(t)) return null;
  const sb = RE_SAVEBACK.test(t), ru = RE_ROUNDUP.test(t);
  // Los dos nombres a la vez: no se sabe a qué posición va. Mejor fuera.
  if (sb === ru) return null;
  return sb ? "saveback" : "roundup";
}

/* LA COMPRA PROGRAMADA (PLAN DE INVERSIÓN) TAMBIÉN SE APUNTA (#684, regla del dueño 03/12/2026: «las
   compras programadas se detectan solas por notificaciones»). Hasta hoy el aviso «Plan de inversión
   ejecutado» era ruido y la compra solo salía días después, con el cargo del banco. Entra en Inversión
   con nombre FIJO «Plan de inversión» (también en `ob_name`): la app lo empareja con ese cargo del banco
   (`cargoPlanTR`, 08-motor-bank.js) y la compra cuenta una vez. Mismo criterio que las recompensas:
   solo lo YA ejecutado; lo que se ejecutará, lo fallido o cancelado y la publicidad siguen fuera. */
export const NOMBRE_PLAN = "Plan de inversión";
const RE_PLAN = /\b(plan(?:es)? de inversion|pla d'inversio|savings plans?|sparplan|inversion programada|aporte periodico)\b/;
const RE_EJECUTADO = /\b(ejecutad[oa]s?|ha ejecutado|executat|executed|ausgefuhrt|completad[oa])\b/;
const RE_PLAN_FUTURO = /\b(se ejecutara|ejecutaremos|s'executara|will be executed|will execute|wird ausgefuhrt|pendiente|pending|manana|tomorrow|morgen|proxim[oa])\b/;
/* #684c (06/12): el aviso real del 02/12 se tiró igual. TR pone el plan en euros ENTEROS («50 €», «€50»),
   que `extraerImporte` no ve (pide decimales), a veces el importe solo en el título, el precio por acción
   al lado, y la coletilla «Próxima ejecución: 02/01» / «Next execution», que NO es futuro: este ya se hizo. */
const RE_PROXIMA_EJEC = /\b(proxima ejecucion|siguiente ejecucion|propera execucio|next execution|nachste ausfuhrung)\b.*$/;
function planEjecutadoTR(texto: string, titulo: string): boolean {
  const t = norm(limpiarTexto(titulo + " " + texto)).replace(RE_PROXIMA_EJEC, "");
  if (!RE_PLAN.test(t) || !RE_EJECUTADO.test(t) || RE_PLAN_FUTURO.test(t) || RE_NEGADO.test(t)) return false;
  return !/\b(no se ha|no ha|not|nicht)\b/.test(t);
}
/* Revisión de Grok (07/12), reproducida en `euros-plan.test.ts`: sin límite a la izquierda «x1234,567 €»
   daba 234567 (medio número), los miles con espacio o espacio duro («1 000,00 €») daban 0 o 1 y «EUR 50»
   o «50 euros» no se leían. Los miles solo con espacio simple/duro/estrecho, no cualquier `\s`: si no,
   «el 07.12.2026 50 €» podía pegar el año con el importe. */
const NUM_EUR = String.raw`\d{1,3}(?:[.,   ]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const RE_EUROS = new RegExp(String.raw`(?:€|\beur\b)\s*(${NUM_EUR})(?!\d|[.,]\d)|(?<![\d.,])(${NUM_EUR})\s*(?:€|eur(?:os?)?\b)`, "gi");
/* El precio por acción NO es el importe («zu je 213,22 €», «Precio 213,22 €», «a 213,22 € por acción»).
   No vale quedarse con la ÚLTIMA cifra: TR también escribe «for €50.00 at €121.27 per share», con el
   importe delante. Se salta lo que es precio y, si solo hay precio, 0: mejor «plan sin importe» que
   apuntar el precio de una acción como dinero invertido. */
/* Un «a»/«at»/«je» suelto NO es precio: «Tu plan de ahorro a 50 €», «je Monat 50 €» son el importe
   (regresión del verificador 08/12). Solo cuenta con contexto de acción delante («0,23 acciones a»,
   «0,4 shares at», «Stück zu je») o detrás («por acción», «je Aktie»). */
const RE_PRECIO_ANTES = /(?:\bzu je|\b(?:acci[oó]n(?:es)?|participaci[oó]n(?:es)?|t[ií]tulos?|shares?|st[üu]ck|aktien?|anteile?|titres|actions)\s+(?:a|at|à|zu|je|de)|\b(?:precio|price|preis|kurs)\b[^€\d]{0,12})\s*$/i;
const RE_PRECIO_DESPUES = /^\s*(?:per share|each|por acci[oó]n|por participaci[oó]n|cada una|(?:pro|je) (?:st[üu]ck|aktie|anteil)|\/\s*acci)/i;
function euros(s: string): number {
  const txt = s || "";
  for (const m of txt.matchAll(RE_EUROS)) {
    const ini = m.index ?? 0;
    if (RE_PRECIO_ANTES.test(txt.slice(Math.max(0, ini - 30), ini)) || RE_PRECIO_DESPUES.test(txt.slice(ini + m[0].length))) continue;
    const n = (m[1] || m[2]).replace(/[   ]/g, "");
    const dec = n.match(/[.,](\d{1,2})$/);
    const ent = (dec ? n.slice(0, -dec[0].length) : n).replace(/[.,]/g, "");
    return parseFloat(ent + (dec ? "." + dec[1] : "")) || 0;
  }
  return 0;
}
/** Importe del plan: el primero pegado a «€»/«EUR» del texto que no sea precio por acción y, si no hay, del título. */
export function importePlanTR(texto: string, titulo: string): number {
  return euros(texto) || euros(titulo);
}
export function planTR(texto: string, titulo: string): boolean {
  return planEjecutadoTR(texto, titulo) && importePlanTR(texto, titulo) > 0;
}
/** Nombre fijo de una fila `inversion` de TR: «Round up», «Saveback» o «Plan de inversión». */
export function nombreInversionTR(texto: string, titulo: string): string {
  const r = recompensaTR(texto, titulo);
  if (r) return NOMBRE_RECOMPENSA[r];
  return planTR(texto, titulo) ? NOMBRE_PLAN : NOMBRE_RECOMPENSA.roundup;
}

/**
 * De qué app venía la notificación. Cambia DÓNDE se puede buscar, no solo cómo se parsea.
 *
 * · "tr"     → Trade Republic. El título es siempre «Trade Republic» y todo va en la frase
 *              («Has gastado 12,50 € en Mercadona»).
 * · "wallet" → Google Wallet. **El título ES el nombre del comercio** y el importe va en el texto
 *              («10638 CORNELLA SPLAU SC» / «76,08 € con Trade Republic Visa Card ••9116»).
 */
export type Fuente = "tr" | "wallet" | "myinvestor";

/* LA APORTACIÓN AL FONDO DE MYINVESTOR SE APUNTA POR SU AVISO (#754 punto 4, encargo del dueño 04/12/2026).
   Aviso real: título «Cargo de FIDELITY MSCI WORLD INDEX P AC en tu cuenta», texto «Se ha realizado un
   cargo de -499,99 € en tu cuenta». Es el dinero que llega a la cuenta y sale al fondo en el mismo paso:
   entra en Inversión con el NOMBRE DEL FONDO como comercio y `ob_name` fijo «Compra de fondo»; la app lo
   suma a la posición que case (`aplicarComprasFondo`, 01-i18n.js) y lo empareja con el cargo del banco
   (como el plan de TR, #684b). Solo un cargo YA hecho y de algo que es un fondo: un recibo domiciliado
   («Cargo de RECIBO ENDESA …») o cualquier otro aviso de MyInvestor sigue fuera. */
export const NOMBRE_COMPRA_FONDO = "Compra de fondo";
const RE_FONDO = /\b(index|indice|fund|fondo|fi|etf|ucits|msci|ftse|s&p|stoxx|nasdaq|acc|ac|dist|clase|class|cartera)\b/;
export function fondoMI(texto: string, titulo: string): string | null {
  const m = limpiarTexto(titulo || "").trim().match(/^cargo de (.+?) en tu cuenta\.?$/i);
  if (!m) return null;
  const t = norm(limpiarTexto(texto || ""));
  if (!/\bse ha realizado un cargo de\b/.test(t) || RE_NEGADO.test(t)) return null;
  if (!RE_FONDO.test(norm(m[1])) || !(extraerImporte(texto) > 0)) return null;
  return m[1].trim();
}

export function clasificar(texto: string, titulo: string, fuente: Fuente = "tr"): Tipo {
  return clasificarConMotivo(texto, titulo, fuente).tipo;
}

/* EL MISMO BUG QUE «BAR STOP», POR LA OTRA PUERTA (14/9/2026).
   El 6/8 se sacó el nombre del comercio de la búsqueda de ruido (IGNORAR), pero «bizum»,
   «recibido» y «transferencia» se seguían buscando en el texto ENTERO, comercio incluido: una
   compra con tarjeta en «BAR EL RECIBIDOR» o «TRANSFERENCIAS GARCÍA» se tiraba como no-gasto, en
   silencio. En una COMPRA CON TARJETA («has gastado / has pagado … en X») lo que va detrás del « en »
   es dato del datáfono y no se mira. En el resto (bizums, transferencias) se mira todo como antes:
   ahí el « en » puede ir en medio de la frase y quitarlo cambiaría un ingreso por ruido.
   Devuelve también el MOTIVO de un descarte: `ingest` lo apunta para que un gasto que no entra deje
   rastro (el «1331 BAR» del padre, 13/9, no dejó ninguno). */
const COMPRA_TARJETA = /\b(has gastado|has pagado|gastaste|pagaste|vas a pagar|vas a gastar|pago con tarjeta|compra con tarjeta|you spent|you paid|spent|has gastat|has pagat|vas pagar|vas gastar)\b/;
/* UN GASTO QUE NO LO ES (R2 de Grok, 28/11/2026). Hasta hoy lo que no era ruido ni bizum salía
   «gasto» por defecto, y la negación (RE_NEGADO) solo protegía las recompensas: una compra
   RECHAZADA o DENEGADA, unos fondos insuficientes, una devolución, una compra de ACCIONES o un
   RESUMEN semanal («you spent … in total») se apuntaban como gasto de verdad. Se mira en la
   `frase` (sin el comercio de detrás del « en »/« at »), así que una tienda «DEVOLUCIONES SL» no
   se pierde. «devolución» suelta NO está: es palabra de comercio y de concepto; solo los verbos. */
/* PUBLICIDAD NO ES UN GASTO (fallo 5 de la 277, 02/12/2026). TR mandó «Invita a tus amigos a
   Trade Republic y obtén un 4,07 % TAE (4 % TIN)…» y se apuntó un gasto de 4,07 € con ese
   concepto: lo que no era ruido salía gasto por defecto, y el único número era un porcentaje.
   Dos reglas, cualquiera basta: frase de promoción (en la frase, nunca en el comercio de detrás
   del « en ») o ningún importe que no sea un porcentaje. */
const RE_PROMO = /\b(invita(?:r)?|invite|amigos?|friends?|obten|obtener|oferta|ofertas|gana|ganar|consigue|regalo|promocion|sorteo|tae|tin)\b/;
const RE_PORCENTAJE = /\d+(?:[.,]\d+)?\s*%/g;
function soloPorcentajes(texto: string): boolean {
  const t = texto || "";
  if (!RE_PORCENTAJE.test(t)) return false;
  RE_PORCENTAJE.lastIndex = 0;
  return !/\d/.test(t.replace(RE_PORCENTAJE, ""));
}
const RE_GASTO_NEGADO = /\b(rechazad[oa]s?|denegad[oa]s?|insuficientes?|declined|devuelt[oa]s?|devolvemos|te hemos devuelto|reembolsos?|reembolsad[oa]s?|refund(?:ed|s)?|acciones|shares|in total|resumen)\b/;
/* LA CABECERA NO ES UN COMERCIO (i305, 18/12/2026). En Wallet el comercio es el TÍTULO y el título
   no se escanea (por «BAR STOP», arriba). Un aviso del canal de pagos titulado «Confirmación de
   pago», «Pago pendiente», «Preautorización» o «Devolución» con importe en el texto entraba como
   gasto con la cabecera de nombre: su pareja tuvo que borrarlos a mano, y el de confirmación
   repetía el pago que Wallet ya había avisado con su comercio. Solo el título ENTERO, para que
   «PAGO DE LA PLAZA» o «DEVOLUCIONES SL» sigan siendo tiendas. */
const RE_CABECERA_WALLET = /^(?:(?:confirmacion|confirmacio) de (?:pago|pagament|compra)|(?:pago|pagament|compra) (?:confirmad[oa]|confirmat|pendiente|pendent|rechazad[oa]|denegad[oa]|rebutjat|autorizad[oa]|autoritzat)|payment (?:confirmed|confirmation|pending|declined|authori[sz]ed)|pending payment|(?:pre-?autori[sz](?:acion|acio|ation))|devolucion|devolucio|reembolso|reemborsament|refund|pago|payment|pagament)$/;
export function cabeceraWallet(titulo: string): string | null {
  const t = norm(limpiarTexto(titulo || "")).replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim();
  return RE_CABECERA_WALLET.test(t) ? t : null;
}
const RUIDO_PALABRA = new Set(["confirma", "autoriza", "aprueba"]);
export function clasificarConMotivo(texto: string, titulo: string, fuente: Fuente = "tr"): { tipo: Tipo; motivo: string | null } {
  /* EN WALLET EL TÍTULO NO SE ESCANEA (2026-08-06).
     El 6/8 se arregló que el ruido de TR no se buscara en el nombre del comercio, porque «BAR STOP»
     picaba en "stop" y el gasto se tiraba en silencio. Ese arreglo saca el comercio del TEXTO, de
     detrás del « en ». Pero en Wallet el comercio va en el TÍTULO, así que el mismo bug volvería
     entero por la otra puerta: un «BAR STOP» o un «CÓDIGO BCN» en el título de Wallet se
     descartaría como ruido. Con `wallet` el título se deja fuera de las dos búsquedas. */
  // MyInvestor solo aporta la compra de su fondo; el resto de sus avisos no es gasto de nadie.
  if (fuente === "myinvestor") return fondoMI(texto, titulo) ? { tipo: "inversion", motivo: null } : { tipo: "ignorado", motivo: "myinvestor: no es compra de fondo" };
  const escaneable = fuente === "wallet" ? "" : titulo;
  const cabecera = fuente === "wallet" ? cabeceraWallet(titulo) : null;
  /* Con el comercio en el texto («Pago confirmado» / «Has pagado 9,90 € en LIDL») sí es el aviso de un
     pago, como el «Pago confirmado: has gastado…» de TR (i305-ingest): cuenta, y `ingest` lo deja
     fuera si solo confirma uno ya apuntado. */
  if (cabecera && !trasComercio(limpiarTexto(texto))) return { tipo: "ignorado", motivo: "wallet: cabecera sin comercio" };
  // Antes que el ruido: «saveback», «redondeo» e «invertido» están en esa lista. Solo de TR.
  if (fuente === "tr" && recompensaTR(texto, titulo)) return { tipo: "inversion", motivo: null };
  if (fuente === "tr" && planEjecutadoTR(texto, titulo)) {
    // Ejecutado pero sin importe en ningún sitio: fuera, con motivo propio para verlo en app_events.
    return importePlanTR(texto, titulo) > 0 ? { tipo: "inversion", motivo: null } : { tipo: "ignorado", motivo: "plan sin importe" };
  }
  const t = norm(escaneable + " " + texto);
  const IGNORAR = [
    "interes", "dividendo", "rendimiento", "rentabilidad",
    "saveback", "redondeo", "round up", "roundup", "round-up",
    "plan de inversion", "inversion programada", "aporte periodico", "savings plan", "saving plan",
    "has invertido", "hemos invertido", "se ha invertido", "invertido",
    "orden de compra", "orden de venta", "orden ejecutada", "ejecutado", "ejecutada", "limit", "stop",
    "deposito", "has anadido", "anadido dinero", "ingresado en tu cuenta", "recarga", "top up", "top-up",
    "alerta de precio", "precio objetivo", "cotizacion",
    "inicio de sesion", "codigo", "seguridad", "dispositivo",
    "confirma", "confirmar", "autoriza", "autorizacion", "aprueba", "aprobacion",
    "verifica el pago", "verificacion", "3d secure", "3ds", "pendiente de confirmacion",
  ];
  /* EL RUIDO SE BUSCA EN LA FRASE, NUNCA EN EL NOMBRE DEL COMERCIO (bug 2026-08-06).
     Antes esta lista se pasaba por el texto ENTERO con `includes`, sin límite de palabra, así que
     cualquier tienda que llevara una de estas palabras dentro se tiraba a la basura EN SILENCIO:
     un «BAR STOP» pica en "stop", «EL LÍMITE» en "limit", «BAR EL DEPÓSITO» en "deposito",
     «CÓDIGO BCN» en "codigo"… Es el gasto del bar que a su padre no le entraba NUNCA, y sin
     rastro que seguir: un `ignorado` ni se guarda, ni avisa, ni deja error en el panel.
     Poner límite de palabra no arregla nada —"stop" en «BAR STOP» ya es palabra entera—: lo que
     falla es DÓNDE se mira. Lo que TR describe (intereses, dividendo, round-up, 3DS, orden
     ejecutada…) va SIEMPRE en la frase; el nombre del comercio es dato del datáfono, no
     descripción. Así que se mira la frase y se deja fuera lo que va detrás del « en ». */
  const frase = norm(escaneable + " " + sinComercio(limpiarTexto(texto)));
  /* «confirma», «autoriza» y «aprueba» son la PETICIÓN del 3DS («Confirma el pago…») y van como
     palabra entera: como trozo de texto «Pago confirmado: has gastado…» o «Compra autorizada…»
     picaban en ellas y un pago ya hecho se tiraba en silencio (i305-tr, 18/12/2026). */
  const ruido = IGNORAR.find((k) => RUIDO_PALABRA.has(k) ? new RegExp("\\b" + k + "\\b").test(frase) : frase.includes(k));
  if (ruido) return { tipo: "ignorado", motivo: "ruido:" + ruido };
  const d =COMPRA_TARJETA.test(frase) ? frase : t;
  const esBizum  = d.includes("bizum");
  const recibido = /(has recibido|recibido|recibiste|te ha enviado|te envio|te ha hecho|has rebut|t'ha enviat|received|sent you)/.test(d);
  const enviado  = /(has enviado|enviaste|le has enviado|has hecho un bizum|has fet un bizum|you sent|enviado a)/.test(d);
  if (esBizum) {
    if (enviado) return { tipo: "gasto_nocard", motivo: null };
    if (recibido) return { tipo: "ingreso", motivo: null };
    return { tipo: "ignorado", motivo: "bizum sin enviado/recibido" };
  }
  if (recibido) return { tipo: "ignorado", motivo: "recibido sin bizum" };
  if (d.includes("transferencia")) return { tipo: "ignorado", motivo: "transferencia" };
  /* Solo aquí, sobre lo que iba a ser gasto por defecto (NO-GO de Grok, 28/11): antes del bloque
     bizum se perdía un bizum con «entradas devueltas» o «acciones del club» en el concepto. Y solo
     en el TEXTO sin lo de tras « en »/« at », nunca en el título: TR pone ahí el comercio
     («ACCIONES SOLIDARIAS», «Refund Shop»). */
  const sinTienda = norm(sinComercio(limpiarTexto(texto)));
  const negado = sinTienda.match(RE_GASTO_NEGADO);
  if (negado) return { tipo: "ignorado", motivo: "gasto-negado:" + negado[1] };
  /* Una DEVOLUCIÓN que abre la frase es dinero que vuelve (i305-tr F2, 18/12/2026): «Devolución de
     12,50 € de Amazon» entraba como gasto de 12,50. Solo al principio: «devolución» suelta es
     palabra de comercio («DEVOLUCIONES SL») y por eso no está en la lista de arriba. */
  if (/^\W*(?:devolucion|devolucio|refund)\b/.test(sinTienda)) return { tipo: "ignorado", motivo: "gasto-negado:devolucion" };
  const promo = frase.match(RE_PROMO);
  if (promo) return { tipo: "ignorado", motivo: "promo:" + promo[1] };
  if (soloPorcentajes(texto)) return { tipo: "ignorado", motivo: "importe-porcentaje" };
  return { tipo: "gasto", motivo: null };
}

export function extraerImporte(texto: string): number {
  // «€1,234.56» (inglés, € delante y coma de miles): sin esto salía 1,234 → 1,23 (revisión 236, P3).
  const m0 = (texto || "").match(/€\s*(\d{1,3}(?:,\d{3})+\.\d{1,2})(?!\d)/);
  if (m0) return parseFloat(m0[1].replace(/,/g, ""));
  const m1 = (texto || "").match(/(\d+(?:\.\d{3})*[.,]\d+)\s*€/);
  if (m1) return parseFloat(m1[1].replace(/\.(?=\d{3})/g, "").replace(",", "."));
  const m2 = (texto || "").match(/(\d+[.,]\d+)/);
  if (m2) return parseFloat(m2[1].replace(",", "."));
  return 0;
}

export function extraerComercio(texto: string, titulo: string): string {
  const m = trasComercio(limpiarTexto(texto));
  // `limpiarTexto` también en el título: es el otro sitio de donde sale el nombre del comercio,
  // y viene igual de sucio (es el mismo dato del datáfono).
  // El punto que cierra la frase de TR no es del nombre (#966, 09/12/2026): «Gastaste 8,20 € en
  // 1801086.» guardaba «1801086.», distinto del «1801086» de Wallet y de su alias por código. Una
  // abreviatura de una letra («S.A.») sí es del nombre y se queda.
  const enFrase = m ? limpiarTexto(m[1]).replace(COLETILLA_ESTADO, "").replace(IMPORTE_COLA, "").replace(/(?<!(?:^|[\s.])\p{L})\.$/u, "").trim() : "";
  return (m ? enFrase : limpiarTexto(titulo)) || "Desconocido";
}

// Bizum recibido en Trade Republic con el nombre DELANTE del verbo: «Ana Pérez Gómez te ha enviado
// un Bizum de 12,20 €.» (título «Transferencia recibida»). Tras el «de» va el importe, así que el
// patrón «de NOMBRE.» no lo veía y el ingreso se apuntaba como «Bizum recibido» (feedback 2026-11-15).
// Solo palabras con letra (nombre y apellidos, y la inicial con punto: «Ana M. Pérez») pegadas al
// inicio de la frase, para no coger nada que no sea una persona: sin nombre claro, o demasiado
// largo, devolvemos "" y se queda el genérico. Los límites de palabra NO usan la marca de límite de palabra del regex: sin la
// bandera u una tilde lo corta y «Elías» pasaba por «El» + «ías» (revisión 2026-11-16).
// El lookbehind evita arrancar justo detrás de una inicial («M. Pérez» no es una frase nueva).
//
// TOPE DE LARGO (restos 2026-11-16): un nombre completo con partículas («Ana María Pérez Gómez de la
// Torre Ruiz») pasaba de 6 palabras y se tiraba, dejando el genérico «Bizum recibido». Las partículas
// (de, del, la, los, y, i, van, bin…) son enlaces, no nombres: no cuentan para el tope de 6 palabras
// de verdad, y el total se limita a 10 tokens. Una frase suelta sigue sin colarse porque tiene que
// ocupar TODO el inicio de la frase hasta el verbo.
const PALABRA_NOMBRE = "(?:\\p{L}\\.|\\p{L}[\\p{L}'’\\-]*)";
const NOMBRE_ANTES_DEL_VERBO = new RegExp(
  "(?:^|(?<!(?:^|\\s)\\p{L})[.!?]\\s+)(" + PALABRA_NOMBRE + "(?:\\s+" + PALABRA_NOMBRE + "){0,9})\\s+" +
  "(?:te\\s+ha|t'ha|t’ha)\\s+(?:enviado|enviat|hecho|fet)\\s+(?:un\\s+)?bizum(?![\\p{L}\\d])", "iu");
const NO_ES_PERSONA = /^(?:trade\s+republic|has|he|se|tu|tus|te|un|una|el|la|hola|bizum|banco)(?![\p{L}'’\-])/iu;
const PARTICULA = /^(?:de|del|dels|d'|d’|la|las|les|los|el|y|i|e|da|das|do|van|von|der|den|bin|ben|al|di|le)$/i;
const MAX_PALABRAS_NOMBRE = 6;
// «El Hadji Diop», «La Rosa»: «el»/«la» abren un nombre real cuando lo que sigue es otro nombre propio
// con mayúscula; «El banco te ha enviado…» o «La empresa…» no. En TODO MAYÚSCULAS la mayúscula no
// distingue, por eso además la lista de genéricos.
const GENERICO_TRAS_ARTICULO = /^(?:banco|bank|empresa|compania|app|aplicacion|usuario|cliente|titular|cuenta|persona|amigo|amiga)$/i;
const sinTildes = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "");

function nombreValido(nombre: string): boolean {
  const toks = nombre.split(/\s+/);
  if (NO_ES_PERSONA.test(sinTildes(nombre))) {
    // Única excepción: artículo (sin tilde: «Él» sigue fuera) + nombre propio con mayúscula.
    const abre = /^(?:El|La|EL|LA)$/.test(toks[0]);
    if (!abre || toks.length < 2 || !/^\p{Lu}/u.test(toks[1]) || GENERICO_TRAS_ARTICULO.test(sinTildes(toks[1]))) return false;
  }
  return toks.filter((w) => !PARTICULA.test(w)).length <= MAX_PALABRAS_NOMBRE;
}

export function extraerPersona(texto: string, prep: "de" | "a"): string {
  if (prep === "de") {
    const antes = limpiarTexto(texto).match(NOMBRE_ANTES_DEL_VERBO);
    if (antes && nombreValido(antes[1])) return limpiarTexto(antes[1]);
  }
  const re = new RegExp("\\b" + prep + "\\s+([^.\\d€]+?)\\s*(?:por\\s+bizum)?\\s*[.!]?$", "i");
  const m = limpiarTexto(texto).match(re);
  return m ? limpiarTexto(m[1]) : "";
}

/**
 * CONCEPTO del movimiento a partir del texto de la notificación (petición 2026-07-24).
 *
 * En el histórico solo se veía «Bizum de María» y había que abrir la app del banco para saber de
 * qué era. El mensaje del bizum SÍ viaja en la noti — normalmente entre comillas o tras un
 * «concepto:» / «motivo:» — pero se descartaba junto con el resto del texto.
 *
 * Devuelve "" cuando no hay nada que valga la pena enseñar (mejor un hueco que ruido: regla de la
 * casa — si no lo sabes, no te lo inventes).
 */
export function extraerConcepto(texto: string, titulo = ""): string {
  const raw = limpiarTexto(texto);
  if (!raw) return "";

  // 1) «concepto: X» / «motivo: X» / «mensaje: X» — lo más explícito, gana siempre.
  const etiqueta = raw.match(/\b(?:concepto|motivo|mensaje|asunto|descripci[oó]n)\s*:\s*(.+?)\s*$/i);
  if (etiqueta) return limpiarConcepto(etiqueta[1]);

  // 2) Entrecomillado: «cena del sábado», "alquiler julio", 'gasolina'.
  const comillas = raw.match(/[«"“']([^»"”']{2,120})[»"”']/);
  if (comillas) return limpiarConcepto(comillas[1]);

  // 3) Bizum sin marca explícita: lo que va detrás de «por» al final de la frase
  //    («Has recibido 20 € de María por la cena»). Ojo: «por Bizum» NO es un concepto.
  const porAlFinal = raw.match(/\bpor\s+(?!bizum\b)([^.!?]{3,120})[.!?]?\s*$/i);
  if (porAlFinal) return limpiarConcepto(porAlFinal[1]);

  return "";
}

function limpiarConcepto(s: string): string {
  const out = limpiarTexto(s)
    .replace(/^[\s:,;.\-–—]+|[\s:,;.\-–—]+$/g, "")
    .trim();
  // Coletillas que no aportan nada (son el «cómo», no el «qué»).
  if (/^(bizum|transferencia|tarjeta|movimiento)$/i.test(out)) return "";
  return out.slice(0, 160);
}

// El motor afina su respuesta segura con el mismo afinado de altas del servidor (tercera tanda).
(globalThis as unknown as { FuvyAfinaAlta?: unknown }).FuvyAfinaAlta = mobilityCategoryOfNewMerchant;
