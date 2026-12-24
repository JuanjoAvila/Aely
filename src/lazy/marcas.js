/* QUÉ MARCA ES ESTE NOMBRE (24/12/2026): la única tabla nombre → marca de Suscripciones, Gastos y Recibos. Los trazos oficiales,
   en marcas-trazos.js (los saca `scripts/logos-inversiones.mjs`). Los dos salen en public/marcas.js, que se pide en reposo y va
   en la caché: sin red también. Quien pinta es `IconoDe` (02-ui-shared); aquí solo se decide.
   ANTE LA DUDA, NINGÚN LOGO: uno equivocado es peor que ninguno. El repo es público: solo marcas que conoce todo el mundo. */
(function(){
  // Qué es cada cosa cuando no hay logo: antes eran las PINTAS del calendario.
  var TIPOS={
    musica:["🎧","#9BD0E0"], deporte:["⚽","#8FD694"], juegos:["🎮","#7B8CDE"], nube:["☁️","#7FB5E8"], prensa:["📰","#6A9FD8"],
    libros:["📚","#E6C36A"], gym:["🏋️","#E8A26A"], video:["🎬","#C58BE8"], series:["📺","#E86F8F"], ia:["🤖","#C9A0E0"]
  };
  // Palabras corrientes que ya dicen de qué va, aunque no se sepa de quién es.
  var DICE={
    musica:"music musica", deporte:"deporte deportes esports sport sports futbol", juegos:"gaming juegos videojuegos psn", nube:"nube cloud nuvol drive backup",
    prensa:"prensa premsa news diario periodico times revista", libros:"libros", gym:"gimnasio gimnas gym fitness", video:"video videos", series:"series"
  };
  /* [cómo se enseña, nombres, logo, qué es, cómo, de quién]. Los nombres se comparan por palabras ENTERAS y sin tildes ni mayúsculas.
     Sin logo ("") la marca se conoce igual: dice qué es y cuenta para no confundirla con otra.
     Cómo: "a" ambigua, solo si el resto del nombre no dice nada más («Orange España» sí, «Orange County» no); "s" además es una
     palabra corriente, y solo vale en una suscripción («Max», «Notion»); "p" es la pasarela: con otra marca al lado, manda la otra. */
  var MARCAS=[
    // Series, cine y vídeo
    ["Netflix", "netflix|netflix com","netflix","series"], ["HBO Max", "hbo max|hbomax|hbo","hbomax","series"], ["HBO Max", "max","hbomax","series","s"],
    ["Prime Video", "prime video|primevideo|amazon prime|amznprime|amzn prime|amazon prime video","primevideo","video","","amazon"], ["Amazon", "amazon|amzn|amazon mktplace|amzn mktp","","","a"],
    ["Disney+", "disney plus|disneyplus","disneyplus","series"], ["Disney+", "disney","disneyplus","series","a"], ["SkyShowtime", "skyshowtime|sky showtime","skyshowtime","series"], ["Filmin", "filmin","filmin","video"],
    ["Apple TV", "apple tv|appletv|apple tv plus","appletv","series","","apple"], ["Movistar Plus+", "movistar plus|movistarplus","movistar","series","","movistar"],
    ["YouTube", "youtube|youtube premium|youtubepremium|google youtube","youtube","video","","google"], ["YouTube Music", "youtube music|youtubemusic","youtubemusic","musica","","google"],
    ["Twitch", "twitch","twitch","video","","amazon"], ["Crunchyroll", "crunchyroll","crunchyroll","series"], ["Paramount+", "paramount plus|paramountplus","paramountplus","series"],
    ["MUBI", "mubi","mubi","video"], ["Plex", "plex","plex","video","s"], ["Letterboxd", "letterboxd","letterboxd","video"],
    // Música, libros y prensa
    ["Spotify", "spotify","spotify","musica"], ["Deezer", "deezer","deezer","musica"], ["Tidal", "tidal","tidal","musica","s"], ["SoundCloud", "soundcloud","soundcloud","musica"],
    ["Apple Music", "apple music","applemusic","musica","","apple"], ["Audible", "audible","audible","libros","","amazon"], ["Kindle", "kindle|kindle unlimited","","libros","","amazon"],
    ["Storytel", "storytel","","libros"], ["Nextory", "nextory","","libros"], ["Scribd", "scribd","","libros"], ["Substack", "substack","substack","prensa"], ["Medium", "medium","medium","prensa","s"], ["Patreon", "patreon","patreon","video"],
    // Deporte y juegos
    ["DAZN", "dazn","dazn","deporte"], ["Strava", "strava","strava","gym"], ["F1 TV", "f1 tv|formula 1","f1","deporte"], ["NBA League Pass", "nba league pass|nba","nba","deporte","a"],
    ["PlayStation", "playstation|playstation plus|playstation network|playstation store|ps plus","playstation","juegos"], ["Xbox", "xbox|game pass|xbox game pass","","juegos","","microsoft"],
    ["Nintendo", "nintendo|nintendo switch online","","juegos"], ["Steam", "steam|steam games|steam purchase|steampowered","steam","juegos","s"], ["Epic Games", "epic games|epicgames","epicgames","juegos"],
    ["Ubisoft", "ubisoft","ubisoft","juegos"], ["Roblox", "roblox","roblox","juegos"], ["EA Play", "ea play|electronic arts","ea","juegos"],
    // Nube, programas e inteligencia artificial
    ["iCloud", "icloud|icloud plus","icloud","nube","","apple"], ["Google One", "google one|google storage|google drive","google","nube","","google"], ["Google", "google","google","","a"],
    ["Google Play", "google play|googleplay","googleplay","","a","google"], ["Apple", "apple|apple services|apple com bill|itunes","apple","","a"],
    ["Dropbox", "dropbox","dropbox","nube"], ["OneDrive", "onedrive","onedrive","nube","","microsoft"], ["Microsoft", "microsoft|microsoft 365|office 365","microsoft","","a"],
    ["ChatGPT", "chatgpt|openai|chatgpt plus","openai","ia"], ["Claude", "claude|claude ai|claude pro|anthropic claude","claude","ia","s"], ["Anthropic", "anthropic","claude","ia"],
    ["Perplexity", "perplexity|perplexity ai","perplexity","ia"], ["Google Gemini", "google gemini|gemini advanced|gemini pro","gemini","ia","","google"], ["Copilot", "copilot","","ia","s"], ["ElevenLabs", "elevenlabs","elevenlabs","ia"],
    ["GitHub", "github|github copilot","github","","","microsoft"], ["Notion", "notion|notion labs","notion","","s"], ["Figma", "figma","figma",""], ["Canva", "canva","",""], ["Adobe", "adobe|adobe creative cloud","adobe",""],
    ["Evernote", "evernote","evernote",""], ["WeTransfer", "wetransfer","wetransfer","nube"], ["Zoom", "zoom|zoom us|zoom video communications","zoom","","s"], ["Discord", "discord|discord nitro","discord","juegos"],
    ["LinkedIn", "linkedin|linkedin premium","linkedin",""], ["Duolingo", "duolingo","duolingo",""], ["Headspace", "headspace","headspace",""], ["Tinder", "tinder","tinder","","s"],
    ["NordVPN", "nordvpn|nord vpn","nordvpn",""], ["ExpressVPN", "expressvpn|express vpn","expressvpn",""], ["Surfshark", "surfshark","surfshark",""], ["Proton", "proton vpn|protonvpn|proton mail|protonmail|proton ag","proton",""],
    ["1Password", "1password","1password",""], ["Bitwarden", "bitwarden","bitwarden",""], ["Telegram", "telegram|telegram premium","telegram",""], ["WordPress", "wordpress","wordpress",""],
    // Teléfono e internet
    ["Movistar", "movistar|telefonica movistar","movistar",""], ["Vodafone", "vodafone","vodafone",""], ["Orange", "orange","orange","","a"], ["O2", "o2","o2","","a"],
    ["Yoigo", "yoigo","",""], ["MásMóvil", "masmovil","",""], ["Pepephone", "pepephone","",""], ["Lowi", "lowi","",""], ["Jazztel", "jazztel","",""], ["Simyo", "simyo","",""], ["Digi", "digi mobil|digi movil","",""], ["Finetwork", "finetwork","",""],
    // Súper y tiendas
    ["Mercadona", "mercadona","",""], ["Carrefour", "carrefour","carrefour",""], ["Lidl", "lidl","lidl",""], ["Aldi", "aldi","aldi",""], ["Eroski", "eroski","",""], ["Alcampo", "alcampo","",""], ["Consum", "consum","",""],
    ["IKEA", "ikea","ikea",""], ["Zara", "zara","zara","","a"], ["MediaMarkt", "mediamarkt|media markt","mediamarkt",""], ["Leroy Merlin", "leroy merlin","leroymerlin",""], ["Decathlon", "decathlon","",""], ["El Corte Inglés", "el corte ingles","",""], ["Primark", "primark","",""],
    ["Fnac", "fnac","fnac",""], ["AliExpress", "aliexpress","aliexpress",""], ["eBay", "ebay","ebay",""], ["Etsy", "etsy","etsy",""], ["Vinted", "vinted","vinted",""], ["Shein", "shein","",""], ["Temu", "temu","",""], ["Wallapop", "wallapop","",""], ["PcComponentes", "pccomponentes","",""],
    // Comer fuera, moverse y viajar
    ["Uber Eats", "uber eats|ubereats","ubereats","","","uber"], ["Uber", "uber|uber trip","uber","","a"], ["Cabify", "cabify","",""], ["Glovo", "glovo|glovoapp","glovo",""], ["Just Eat", "just eat|justeat","justeat",""],
    ["McDonald's", "mcdonalds|mcdonald s|mc donalds|mc donald s","mcdonalds",""], ["Burger King", "burger king","burgerking",""], ["KFC", "kfc","kfc",""], ["Starbucks", "starbucks","starbucks",""], ["Domino's", "dominos|domino s","",""],
    ["Ryanair", "ryanair","ryanair",""], ["easyJet", "easyjet","easyjet",""], ["Iberia", "iberia","iberia","","a"], ["Vueling", "vueling","",""], ["Renfe", "renfe","",""], ["Alsa", "alsa","","","a"], ["Booking.com", "booking com|bookingcom","booking",""], ["Airbnb", "airbnb","airbnb",""],
    ["Repsol", "repsol","",""], ["Cepsa", "cepsa","",""], ["Moeve", "moeve","",""], ["Galp", "galp","",""], ["Shell", "shell","","","a"], ["Iberdrola", "iberdrola","",""], ["Octopus Energy", "octopus energy|octopusenergy","",""], ["TotalEnergies", "totalenergies|total energies","",""], ["Endesa", "endesa","",""], ["Naturgy", "naturgy","",""],
    // Pasarelas: dicen por dónde se paga, no qué se paga
    ["PayPal", "paypal","paypal","","p"], ["Klarna", "klarna","klarna","","p"], ["Apple Pay", "apple pay","","","p"], ["Google Pay", "google pay","","","p"], ["SumUp", "sumup|sum up","","","p"], ["Bizum", "bizum","","","p"]
  ];
  // Lo que suele acompañar a una marca sin cambiar de quién es.
  var RUIDO=new Set(("com es www https http net eu app bill help pay payment payments pago pagos compra recibo factura cargo subscription subscriptions suscripcion subscripcio sub membership member "+
    "sa sau sl slu slne ltd limited inc llc gmbh ab bv ag spa sarl plc co international internacional europe europa emea iberica services service servicios digital media online store shop tienda "+
    "premium plus pro basic basico standard estandar individual familiar family familia duo student estudiante anual mensual monthly annual year mes plan cuota ads con sin anuncios "+
    "espana spain espagne esp dublin irl ie luxembourg lux lu amsterdam nl stockholm se london gb uk us usa the de del la el los y").split(" "));
  // La tienda de un canal vende camisetas y el estadio solo lleva el nombre: «Netflix Store», «Spotify Camp Nou». La PlayStation Store sí es suya.
  var VETO=/\b(store|shop|tienda|camp nou)\b/, CANAL={series:1,video:1,musica:1,deporte:1};
  // Con una de estas es otro negocio, por muy conocida que sea la otra palabra: «Bar Orange», «Fundas Apple».
  var OTRO=new Set(("bar bares cafe cafeteria restaurante restaurant pizzeria panaderia forn horno bodega taberna hotel hostal pension apartamentos peluqueria barberia estetica academia escuela colegio "+
    "autoescuela taller talleres garaje clinica dental farmacia veterinaria gestoria inmobiliaria estanco kiosco quiosco papeleria libreria ferreteria floristeria joyeria bazar locutorio lavanderia tintoreria "+
    "reparacion reparaciones fundas accesorios disfraces entradas arena estadio stadium teatro museo parque fundacion asociacion club comunidad county").split(" "));
  // Donde nadie cobra una suscripción ni un teléfono: en el súper, «Orange» es una naranja.
  var COMIDA={super:1,pan:1,bares:1,heladeria:1,salud:1,pelu:1,belleza:1,mascotas:1};
  var SUSCR={suscripciones:1,ia:1,gaming:1};
  // Categorías que no dicen qué es: ahí manda el tipo que se lee en el nombre.
  var VAGAS={suscripciones:1,ocio:1,recibos:1,compras:1,otros:1};

  var porPalabra=new Map(), porDice=new Map();
  MARCAS.forEach(function(m){ var x={nombre:m[0],logo:m[2],tipo:m[3],como:m[4]||"",de:m[5]||"",id:m[2]||m[1].split("|")[0]};
    m[1].split("|").forEach(function(f){ var w=f.split(" "), l=porPalabra.get(w[0]); if(!l) porPalabra.set(w[0],l=[]); l.push({w:w,m:x}); }); });
  porPalabra.forEach(function(l){ l.sort(function(a,b){ return b.w.length-a.w.length; }); });
  Object.keys(DICE).forEach(function(k){ DICE[k].split(" ").forEach(function(w){ porDice.set(w,k); }); });

  function busca(nombre,cat){
    // recNorm quita el «+», y «disney» a secas puede ser la tienda.
    var ws=recNorm(String(nombre||"").replace(/disney\s*\+/ig,"disney plus")).split(" ").filter(Boolean), hay=[], resto=[], i=0, tipo="";
    while(i<ws.length){
      var f=(porPalabra.get(ws[i])||[]).find(function(x){ return x.w.every(function(w,j){ return ws[i+j]===w; }); });
      if(f){ if(hay.indexOf(f.m)<0) hay.push(f.m); i+=f.w.length; } else resto.push(ws[i++]);
    }
    // La casa madre al lado de lo suyo no es otra marca: «Google YouTube», «Movistar Movistar Plus».
    var son=hay.filter(function(m){ return m.como!=="p"&&!hay.some(function(o){ return o!==m&&o.de&&o.de===m.id; }); });
    var solo=resto.every(function(w){ return RUIDO.has(w)||/\d/.test(w); }), otro=resto.some(function(w){ return OTRO.has(w); });
    if(!son.length&&solo) son=hay.length===1?hay:[];
    var m=son.length&&son.every(function(x){ return x.id===son[0].id; })?son[0]:null;
    if(m&&(otro||(m.como==="a"||m.como==="s")&&(!solo||COMIDA[cat])||m.como==="s"&&cat&&!SUSCR[cat]||CANAL[m.tipo]&&VETO.test(resto.join(" ")))) m=null;
    if(m) tipo=m.tipo; else if(!otro) resto.forEach(function(w){ tipo=tipo||porDice.get(w)||""; });
    var t=(!cat||VAGAS[cat])&&TIPOS[tipo];
    // `nombre`: cómo se llama la marca, limpio, para Recibos («Octopus Energy»). Solo para enseñar: nada se empareja por él.
    return {marca:m&&m.logo||"",nombre:m?m.nombre:"",icon:t?t[0]:"",color:t?t[1]:""};
  }
  // El calendario y la lista preguntan por los mismos nombres en cada repintado.
  var vistas=new Map();
  window.mcMarcaDe=function(nombre,cat){
    var k=nombre+"|"+(cat||""), x=vistas.get(k);
    if(!x){ if(vistas.size>3000) vistas.clear(); vistas.set(k,x=busca(nombre,cat)); }
    return x;
  };
  /* El nombre de un recibo para leerlo: limpio si la marca es segura y el texto es el del banco, letra por letra. Lo que no se
     pueda demostrar que escribió el banco lo puso él, y se queda. `obName`: cómo lo llamaba el banco antes de renombrarlo él. */
  var delBanco=new WeakMap();
  window.mcMarcaRecibo=function(nombre,cat,gastos){
    var limpio=mcMarcaDe(nombre,cat).nombre, s;
    if(!limpio||!gastos) return nombre;
    if(!(s=delBanco.get(gastos))) delBanco.set(gastos,s=new Set(gastos.map(function(e){ return e&&esFilaDeBanco(e)?String(e.obName||e.merchant||"").trim():""; })));
    return s.has(nombre)?limpio:nombre;
  };
  /* Las de cuadro entero (T[0]===0): el fondo es un trazo más, que rebasa la caja de 24 hasta el borde del cuadro. Es lo que mide la
     casilla del calendario (el logo ocupa el 71 % de su lado) y con su misma esquina, el 27,5 %: por eso el lienzo no sabe nada de esto. */
  var CUADRO="M4.39-4.9H19.61A9.3 9.3 0 0 1 28.9 4.4V19.6A9.3 9.3 0 0 1 19.61 28.9H4.39A9.3 9.3 0 0 1-4.9 19.6V4.4A9.3 9.3 0 0 1 4.39-4.9Z";
  function trazo(id){ var T=MARCAS_TRAZOS[id]; return !T?null:T[0]?T:[24,24,T[1],CUADRO].concat(T.slice(2)); }
  window.mcMarcaSvg=function(id,px){
    var T=trazo(id), lleno=T[3]===CUADRO, p=[], i; for(i=2;i<T.length;i+=2) p.push(React.createElement("path",{key:i,fill:"#"+T[i],d:T[i+1]}));
    if(lleno) px=px/0.64; // `IconoDe` pide el 64 % de su cuadro. La caja va algo recortada: así la esquina tapa el filo blanco de debajo
    return React.createElement("svg",{width:px,height:px,viewBox:lleno?"-4.75 -4.75 33.5 33.5":"0 0 "+T[0]+" "+T[1],style:{display:"block"}},p);
  };
  window.mcMarcaTrazo=trazo;
  window.mcMarcaLogos=MARCAS.map(function(m){ return m[2]; }).filter(function(x,i,l){ return x&&l.indexOf(x)===i; });
})();
