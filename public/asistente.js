/* ASISTENTE DE ÓRDENES, SIN MODELO Y SIN RED (#938, fase 1).
   Entiende una frase («el cargo de 25 es la piscina») mirando solo el estado del móvil y devuelve
   DATOS: una frase, unas opciones o una propuesta. Aquí no hay `set`, ni nube, ni diálogos: quien
   pinta pregunta «¿Hago esto?» y escribe después del «Sí». Ante la duda no propone nada, porque una
   orden mal entendida mueve dinero de sitio. Va aparte del bundle: se carga al preguntar.
   Los textos salen como {k,v} (clave y valores para `tf`) o {s} (texto ya hecho). */
(function(){
  const DIA=864e5, VENTANA_DIAS=60, MAX_OPCIONES=5;
  const lista=function(s){ return new Set(s.split(/\s+/)); };
  const txt=function(k,v){ return v?{k:k,v:v}:{k:k}; };
  const dice=function(k,v){ return {frase:txt(k,v)}; };

  /* ---------- Vocabulario (es, en, ca), ya sin acentos ---------- */
  const COPULA=lista("es son eran is are was were eren");
  const ENLACE=lista("con with amb en in to a al como as com into per");
  const NOMBRE_CARGO=lista("cargo cargos movimiento movimientos gasto gastos pago apunte adeudo charge charges payment transaction expense carrec carrecs moviment moviments despesa despeses pagament");
  const VERBO=lista("pongas ponga cambies muevas pases marques enlaces vincules asignes clasifiques posis canvi canviis marquis enllacis pon ponlo ponla ponme poner cambia cambialo cambiala cambiar mueve muevelo mover pasa pasalo pasala pasar marca marcalo marcala marcar enlaza enlazalo enlazar vincula vincularlo vincular asigna asignalo asignar clasifica clasificar recategoriza recategorizar categoriza put set change move mark link assign categorize categorise recategorize recategorise posa posal canvia canviar mou marcal enllaca enllacal enllacar vinculal assigna classifica recategoritza");
  const LLEGO=lista("llego llegado llegaron paso pasado cobrado cobro cobraron arrived came charged arribat arriba cobrat vingut passat");
  const EXPLICITA=lista("categoria category recategoriza recategorizar categoriza categorize categorise recategorize recategorise recategoritza clasifica clasificar classifica");
  const RECIBO=lista("recibo recibos bill bills rebut rebuts");
  const CUOTA=lista("cuota cuotas installment instalment quota quotes deuda debt deute");
  const TRASPASO=lista("traspaso traspasos transfer traspas");
  const EFECTIVO=lista("efectivo cajero retirada cash atm withdrawal efectiu caixer");
  // Palabras que no cambian lo que se pide. Las que no están ni aquí ni en los datos frenan la orden.
  const VACIAS=lista("el la los las lo un una unos unas uno de del al y e o ya se ha han he hay me te mi mis tu tus su este esta esto ese esa eso aquel estos estas que favor por hola oye importe euros euro eur dia banco cuenta cuentas entre puedes podrias quiero creo mismo "+
    "the this that these those an of it its my your for from please has have just already receipt can you could i want think own between accounts account amount on at and one "+
    "els les l d s n unes aquest aquesta aquests aquestes aixo aquell meu meva meus meves seu ja va si us plau compte comptes vull crec pots dels als hi ho m em");
  const MESES=[["enero","january","gener","ene","jan","gen"],["febrero","february","febrer","feb"],["marzo","march","marc","mar"],["abril","april","abr","apr"],["mayo","may","maig","mai"],["junio","june","juny","jun"],["julio","july","juliol","jul"],["agosto","august","agost","ago","aug"],["septiembre","september","setembre","setiembre","sep","set"],["octubre","october","oct"],["noviembre","november","novembre","nov"],["diciembre","december","desembre","dic","dec","des"]];
  const MES_DE={}; MESES.forEach(function(ns,i){ ns.forEach(function(n){ MES_DE[n]=i+1; }); });
  // Cómo llama la gente a una categoría cuando no usa su nombre. Los nombres salen de la app.
  const SINONIMOS={agua:"agua aigua aigues water",luz:"luz llum electricidad electricity electricitat",gas:"gas",super:"super supermercado supermarket supermercat",
    bares:"bar bares restaurante restaurantes restaurant restaurants",gasolina:"gasolina benzina petrol fuel",ropa:"ropa roba clothes clothing",seguros:"seguro seguros insurance asseguranca",
    telefonia:"telefono internet phone telefon",viajes:"viaje viajes travel trip viatge viatges",salud:"salud health salut farmacia pharmacy",regalos:"regalo regalos gift gifts regal regals",ocio:"ocio leisure lleure oci"};
  // El recibo se llama como lo puso el banco; la persona lo dice en su idioma.
  const MISMO=["piscina pool","alquiler rent lloguer","hipoteca mortgage","gimnasio gym gimnas","comunidad community comunitat","coche car cotxe","prestamo loan prestec","escuela colegio school escola"].map(function(g){ return g.split(" "); });
  const iguales=function(w){ return MISMO.find(function(g){ return g.indexOf(raiz(w))>=0; })||[raiz(w)]; };

  /* ---------- Frase → palabras, días e importes ---------- */
  const normal=function(q){
    return String(q||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/l·l/g,"ll")
      .replace(/n['’]t\b/g," not").replace(/['’]/g," ").replace(/(\d)\s*(?:€|eur(?:os?)?\b)/g,"$1 €");
  };
  const dos=function(n){ return (n<10?"0":"")+n; };
  const isoDe=function(y,m,d){ return y+"-"+dos(m)+"-"+dos(d); };
  const diaValido=function(y,m,d){ return m>=1&&m<=12&&d>=1&&new Date(y,m-1,d).getMonth()===m-1; };
  const msDia=function(iso){ return Date.parse(diaMadrid(iso)+"T00:00:00Z"); };
  // «1.290,41», «1,290.41», «2.700» y «230.5»: un solo separador con tres cifras detrás es de miles.
  const numeroDe=function(s){
    const c=s.lastIndexOf(","), p=s.lastIndexOf("."), i=Math.max(c,p);
    let ent=s, dec="";
    if(i>=0&&(c>=0&&p>=0||s.indexOf(s[i])===i&&s.length-i-1!==3)){ ent=s.slice(0,i); dec=s.slice(i+1); }
    if(dec.length>2) return null;
    return {cent:Number(ent.replace(/[.,]/g,""))*100+Number((dec+"00").slice(0,2)), exacto:!!dec};
  };
  const MES_RE=Object.keys(MES_DE).sort(function(a,b){ return b.length-a.length; }).join("|");
  const MES_LARGO_RE=MESES.map(function(ns){ return ns.filter(function(n){ return n.length>3; }).join("|"); }).join("|");
  function lee(texto, ahora){
    const hoy=new Date(ahora), Y=hoy.getFullYear(), M=hoy.getMonth()+1, D=hoy.getDate();
    const fechas=[], nums=[]; let mala=false;
    const pon=function(desde,hasta){ fechas.push({desde:desde,hasta:hasta||desde}); return " #d"+(fechas.length-1)+" "; };
    const resta=function(n){ return isoLocal(new Date(Y,M-1,D-n)); };
    // Sin año, el último día así que ya pasó: los cargos son del pasado.
    const dia=function(d,m,y){
      d=+d; m=+m; y=y?(+y<100?2000+ +y:+y):(m*100+d>M*100+D?Y-1:Y);
      if(!diaValido(y,m,d)){ mala=true; return " "; }
      return pon(isoDe(y,m,d));
    };
    const mes=function(m,y){ return pon(isoDe(y,m,1),isoDe(y,m,new Date(y,m,0).getDate())); };
    const s=(" "+normal(texto)+" ")
      .replace(/(^|[^\d.,\/-])(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{4}|\d{2}))?(?![\d\/-]|[.,]\d)/g,function(_,a,d,m,y){ return a+dia(d,m,y); })
      .replace(new RegExp("\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:de |d |of )?("+MES_RE+")\\b(?:\\s+(?:de |del )?(20\\d\\d)\\b)?","g"),function(_,d,m,y){ return dia(d,MES_DE[m],y); })
      .replace(new RegExp("\\b("+MES_LARGO_RE+")\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?![.,]\\d)","g"),function(_,m,d){ return dia(d,MES_DE[m]); })
      .replace(/\b(anteayer|abans d ahir|day before yesterday)\b/g,function(){ return pon(resta(2)); })
      .replace(/\b(ayer|yesterday|ahir)\b/g,function(){ return pon(resta(1)); })
      .replace(/\b(hoy|today|avui)\b/g,function(){ return pon(resta(0)); })
      .replace(/\b(este mes|this month|aquest mes)\b/g,function(){ return mes(M,Y); })
      .replace(/\b(mes pasado|last month|mes passat)\b/g,function(){ return M===1?mes(12,Y-1):mes(M-1,Y); })
      .replace(new RegExp("\\b(?:en|de|d|in|of|al)\\s+("+MES_LARGO_RE+"|may)\\b(?:\\s+(?:de |del )?(20\\d\\d)\\b)?","g"),function(_,m,y){ const n=MES_DE[m]; return mes(n,y?+y:(n>M?Y-1:Y)); })
      // «del 7», «día 7», «the 7th»: día del mes; «de 7» o «7 €» es un importe.
      .replace(/\b(?:(?:del|dia)\s+(\d{1,2})(?!\d|[.,]\d|\s*€)|(\d{1,2})(?:st|nd|rd|th)\b)/g,function(tal,a,b){
        const d=+(a||b); if(d<1||d>31) return tal;
        const x=new Date(Y,d>D?M-2:M-1,1);
        return dia(d,x.getMonth()+1,x.getFullYear());
      })
      .replace(/(^|[^a-z0-9#.,])[-+]?(\d[\d.,]*\d|\d)(?![a-z\d])(?:\s*€)?/g,function(tal,a,n,i,todo){
        const v=numeroDe(n); if(!v){ mala=true; return a+" "; }
        // El menos pegado al número es su signo; con espacio («25 - es…») es un guion que separa.
        v.menos=/(?:^|[^a-z0-9])[-−–]€?$/.test(todo.slice(0,i+tal.indexOf(n)));
        nums.push(v); return a+" #n"+(nums.length-1)+" ";
      });
    return {toks:s.replace(/[,;:]/g," | ").match(/#[dn]\d+|\||[a-z0-9]+/g)||[], fechas:fechas, nums:nums, mala:mala, plano:s};
  }

  /* ---------- Movimientos ---------- */
  const palabras=function(s){ return recNorm(s).split(" ").filter(Boolean); };
  const raiz=function(w){ return w.length>3?w.replace(/s$/,""):w; };
  const diaDe=function(x){ return diaMadrid(x.date); };
  const nombreDe=function(x){ return x.merchant||x.obName||""; };
  const cargoTxt=function(x){ return [eur(Math.abs(Number(x.amount)||0)),fmtIsoCorto(diaDe(x)),nombreDe(x)].filter(Boolean).join(" · "); };
  // «112» vale para 112,67; con decimales, el céntimo exacto.
  // «-25» no es el cargo de 25: lo que sale se guarda en positivo, y en negativo solo lo que entra.
  const casaNum=function(n,importe){ if(n.menos&&!(Number(importe)<0)) return false; const c=Math.round(Math.abs(Number(importe))*100); return n.exacto?c===n.cent:Math.floor(c/100)*100===n.cent; };
  function vivos(s, ahora, sinVentana, conDudosos){
    const del=expenseDeletedSet(s), hoy=msDia(isoLocal(new Date(ahora)));
    return (s.expenses||[]).filter(function(x){
      if(!x||!Number(x.amount)||x.possibleDup&&!conDudosos||expenseIsTombstoned(x,del)) return false;
      const d=msDia(x.date); return isFinite(d)&&(sinVentana||Math.abs(d-hoy)<=VENTANA_DIAS*DIA);
    });
  }
  const palabrasDe=function(x){ return new Set(palabras([x.merchant,x.obName,x.note].filter(Boolean).join(" ")).map(raiz)); };
  // `sobran`: palabras que no lleva ningún movimiento y que, por tanto, no se han entendido.
  function busca(filas, ref){
    const sobran=[], usar=[], bolsas=ref.palabras.length?filas.map(palabrasDe):[];
    ref.palabras.forEach(function(w){ (bolsas.some(function(b){ return b.has(raiz(w)); })?usar:sobran).push(w); });
    const out=filas.filter(function(x,i){
      const d=diaDe(x);
      return ref.nums.every(function(n){ return casaNum(n,x.amount); })&&ref.fechas.every(function(f){ return d>=f.desde&&d<=f.hasta; })&&
        usar.every(function(w){ return bolsas[i].has(raiz(w)); });
    });
    return {filas:out.sort(function(a,b){ return msDia(b.date)-msDia(a.date); }), sobran:sobran};
  }

  /* ---------- A qué se refiere: categoría, recibo, deuda ---------- */
  function nombresDeCategoria(){
    const de=new Map(), pon=function(n,id){ n=palabras(n).map(raiz).join(" "); if(n&&!de.has(n)) de.set(n,id); };
    XC.forEach(function(c){ pon(c.name,c.id); pon(catName(c.id),c.id); });
    Object.keys(SINONIMOS).forEach(function(id){ SINONIMOS[id].split(" ").forEach(function(n){ pon(n,id); }); });
    // «Bares y restaurantes»: cada parte también vale, pero nunca por delante de un nombre entero.
    XC.forEach(function(c){ [c.name,catName(c.id)].forEach(function(n){ const p=normal(n).split(/ (?:y|i|and|e) |,/); if(p.length>1) p.forEach(function(x){ pon(x,c.id); }); }); });
    return de;
  }
  function categoriaEn(toks, nombres, explicita){
    for(let n=Math.min(4,toks.length);n>0;n--) for(let i=0;i+n<=toks.length;i++){
      const id=nombres.get(toks.slice(i,i+n).map(raiz).join(" "));
      // «recibo» es casi siempre la cosa, no la categoría «Recibos».
      if(id&&(id!=="recibos"||explicita)) return {id:id, usa:toks.slice(i,i+n)};
    }
    return null;
  }
  // De los que comparten palabra con la frase, los que más comparten.
  function porNombre(cosas, toks){
    let max=0, out=[]; const usa=new Set();
    const dichas=toks.filter(function(w){ return w.length>=3&&!VACIAS.has(w)&&!CUOTA.has(w)&&!RECIBO.has(w); });
    (cosas||[]).forEach(function(f){
      if(!f||!f.id) return;
      const mias=new Set(palabras(f.name).map(raiz)), dan=dichas.filter(function(w){ return iguales(w).some(function(q){ return mias.has(q); }); });
      if(!dan.length||dan.length<max) return;
      if(dan.length>max){ max=dan.length; out=[]; usa.clear(); }
      out.push(f); dan.forEach(function(w){ usa.add(w); });
    });
    return {cosas:out, usa:Array.from(usa)};
  }
  const catDeRecibo=function(f){ return f.category&&f.category!=="otros"&&f.category!=="recibos"?f.category:autoCategory(f.name||""); };

  /* ---------- Herramientas: de ids a propuesta, o a por qué no ---------- */
  const no=function(k,v,firme){ return {frase:txt(k,v), firme:!!firme}; };
  const propone=function(herramienta,args,puntos,extra){ return {propuesta:Object.assign({herramienta:herramienta,args:args,puntos:puntos},extra||{})}; };
  const punto=function(k,valor){ return [txt(k), typeof valor==="string"?{s:valor}:valor]; };
  const importeRecibo=function(f,m,y){ const a=Number(fixedBancoIn(f,m,y)); return a>0?a:Number(f.amount)||0; };
  const reciboTxt=function(f,m,y){ return (f.name||"")+" · "+eur(importeRecibo(f,m,y)); };
  const mesDe=function(x,ahora,s,f){ return fixedMesCargo(s,f,x,ahora); };
  // Si el cambio mete o saca el cargo del presupuesto, la tarjeta lo dice: es la cifra que se mueve.
  const cuentaPunto=function(puntos,antes,despues,x){
    const z=despues.expenses.find(function(e){ return e&&e.id===x.id; }), a=expenseCountsBudget(x,antes), b=expenseCountsBudget(z,despues);
    if(a!==b) puntos.push(punto("as_p_gastado",txt(b?"as_p_vuelve_a_contar":"as_p_deja_de_contar",{x:eur(x.amount)})));
  };
  // Los mismos pasos que dan la ficha de Gastos y Recibos, sobre el estado que se le pase. → {state,subir} o null.
  function aplicaEnlace(s, a){
    const f=(s.fixed||[]).find(function(r){ return r&&r.id===a.fixedId; }), x=(s.expenses||[]).find(function(e){ return e&&e.id===a.expenseId; });
    if(!f||!x) return null;
    if(a.modo==="adelantar"){ const r=marcarCargoAdelantado(s,x.id,f); return r?{state:r.state,subir:[r.e]}:null; }
    let base=s, subir=[];
    if(a.modo==="cambiar"){
      const de=(s.fixed||[]).find(function(r){ return r&&r.id===a.fromId; }), q=de&&fixedMesCargo(s,de,x), u=de&&reciboDesenlazar(s,de,x,q.y,q.m,q.today);
      if(!u) return null;
      base=u.state; if(u.e) subir=[u.e];
    }
    const l=linkFixedPayment(base,x.id,f.id,a.y,a.m,a.today), cede=fixedPaymentCedeUI(base,x,f,a.y,a.m,a.today);
    if(l===base) return null;
    const mk=marcarCargosEnlazados(l,a.y,a.m,a.today,x.id,base);
    // Si la fila sube con la marca nueva, la copia sin marca del paso anterior sobra.
    return {state:mk.state, cede:cede, subir:filasSinMarca(base,l).concat(mk.subir.length?mk.subir.slice(0,1):subir)};
  }
  function reciboDelCargo(s, x){
    const marca=cargoDeRecibo(x,s); if(marca) return marca.id;
    const rel=expensePaymentRelationUI(s,x); if(rel&&rel.kind==="fixed") return rel.id;
    const p=withdrawalReceiptLink(s,x); return p?p.id:null;
  }
  function enlazar(s, x, f, ahora){
    const c=cargoTxt(x), v={cargo:c,recibo:f.name||""}, t0=mesDe(x,ahora,s,f), h=madridYmdParts(+new Date(ahora)), id=fixedPaymentIdentity(expenseBankOf(x),x);
    if(reciboVetado(s,f.id,reciboNoIdentidad(x),x.id)) return no("as_vetado",v,true);
    if(x.debtId) return no("as_es_cuota",v,true);
    const fromId=reciboDelCargo(s,x);
    if(fromId===f.id) return no("as_ya_enlazado",v,true);
    // Mes en curso y siguiente: un recibo que cobra antes de su día ya puede estar pagado con él.
    // Visto desde el mes siguiente, hoy es un día negativo, y así lo cuenta `fixedPaymentAdelantado`.
    const meses=[0,1].map(function(k){ const d=new Date(h.y,h.m-1+k,1); return {y:d.getFullYear(),m:d.getMonth()+1,today:h.d-(k?new Date(h.y,h.m,0).getDate():0)}; });
    if(meses.some(function(q){ return reciboPagadoCon(fixedPaymentState(s,f,q.y,q.m,q.today))===id; })) return no("as_ya_enlazado",v,true);
    // `antes` no se enseña ni se usa al escribir: es para que `vigente` note que la ficha ya es otra.
    const args={expenseId:x.id,fixedId:f.id,fromId:null,modo:"enlazar",antes:x.category,y:t0.y,m:t0.m,today:t0.today};
    if(fromId!=null){
      if(!(s.fixed||[]).some(function(r){ return r&&r.id===fromId; })) return no("as_no_admite",v,true);
      args.modo="cambiar"; args.fromId=fromId;
    }
    let r=aplicaEnlace(s,args), q=t0;
    if(!r&&args.modo==="enlazar"){
      const mes=meses.find(function(p){ const a=fixedPaymentAdelantado(s,f,p.y,p.m,p.today,false); return a&&a.id===x.id; });
      if(mes){ q=mes; Object.assign(args,mes,{modo:"adelantar"}); r=aplicaEnlace(s,args); }
    }
    if(!r) return no(fixedPaymentEvidence(fixedPaymentState(s,f,t0.y,t0.m,t0.today))?"as_recibo_ya_pagado":"as_no_admite",v);
    const puntos=[punto("as_p_cargo",c)];
    if(args.fromId!=null) puntos.push(punto("as_p_antes",reciboTxt(s.fixed.find(function(o){ return o&&o.id===args.fromId; }),q.m,q.y)));
    puntos.push(punto("as_p_recibo",reciboTxt(f,q.m,q.y)));
    if(r.cede){ args.cede=r.cede.identity; puntos.push(punto("as_p_ojo",txt("f_receipt_cede",{merchant:r.cede.x.merchant,date:fmtIsoCorto(diaMadrid(r.cede.x.date))}))); }
    cuentaPunto(puntos,s,r.state,x);
    if(args.modo==="enlazar") fixedPaymentManualLinkWarnings(s,x,f,t0.y,t0.m,t0.today).forEach(function(w){
      puntos.push(punto("as_p_ojo",txt("as_p_posible_repetido",{recibo:w.name,dia:fmtIsoCorto(w.date)})));
    });
    return propone("enlazar",args,puntos);
  }
  function recategorizar(s, x, cat){
    const c=cargoTxt(x), v={cargo:c,cat:catName(cat)};
    if(!CAT[cat]||CAT_NEUTRAS[cat]||cat==="bizum") return no("as_cat_no",v);
    if(x.debtId) return no("as_es_cuota",v,true);
    if(!(Number(x.amount)>0)||CAT_NEUTRAS[x.category]||traspasoPropioDerivado(x,s)) return no("as_cat_neutra",v,true);
    if(x.category===cat) return no("as_ya_categoria",v,true);
    // El mismo predicado que `setCat`: lo que la tarjeta cuenta es lo que va a cambiar.
    const k=catKey(x.merchant), aprende=!!k&&x.merchant!=="Movimiento";
    const hermanos=aprende?s.expenses.filter(function(e){ return e&&e.id!==x.id&&e.category==="otros"&&catKey(e.merchant)===k; }).map(function(e){ return e.id; }):[];
    const puntos=[punto("as_p_cargo",c),punto("as_p_categoria",catName(x.category)+" → "+catName(cat))];
    if(aprende) puntos.push(punto("as_p_aprende",txt("as_p_aprende_txt",{comercio:x.merchant,cat:catName(cat)})));
    if(hermanos.length) puntos.push(punto("as_p_tambien",txt(hermanos.length===1?"as_p_hermano":"as_p_hermanos",{n:hermanos.length,comercio:x.merchant})));
    return propone("recategorizar",{expenseId:x.id,cat:cat,antes:x.category,hermanos:hermanos},puntos);
  }
  function cuota(s, x, d){
    const c=cargoTxt(x), v={cargo:c,deuda:d.name||""};
    if(x.debtId) return no(x.debtId===d.id?"as_ya_cuota":"as_es_cuota",v,true);
    if(reciboDelCargo(s,x)!=null) return no("as_es_de_recibo",v,true);
    if(metaDeGasto(x)) return no("as_es_de_meta",v,true);
    if(CAT_NEUTRAS[x.category]&&x.category!==DEUDA_CAT.id||traspasoPropioDerivado(x,s)) return no("as_cat_neutra",v,true);
    // Como la baldosa «Deuda»: vale aunque el calendario ya la dé por pagada, que es justo cuando el
    // cargo suelto se cuenta dos veces. No vale lejos de su día ni si otro cargo suyo ya la cubre.
    const k=cuotaCargoCercano(d,dateMs(diaDe(x)));
    if(!k||k.dias>CUOTA_ALIAS_DIAS||!(k.importe>0)||!debtCuotaDelPlazo(d,d.id+"|"+k.key)) return no("as_cuota_no",v);
    const ya=s.expenses.reduce(function(a,e){ return e&&e.debtId===d.id&&!e.possibleDup&&cuotaCargoCercano(d,dateMs(diaDe(e))).key===k.key?a+Number(e.amount):a; },0);
    const r=ya+0.5<k.importe?marcarCuotaAMano(s,x.id,d.id):null;
    if(!r) return no("as_cuota_no",v);
    const puntos=[punto("as_p_cargo",c),punto("as_p_deuda",txt("as_p_deuda_txt",{deuda:d.name||"",cuota:eur(k.importe)}))];
    if(x.category!==DEUDA_CAT.id) puntos.push(punto("as_p_categoria",catName(x.category)+" → "+catName(DEUDA_CAT.id)));
    cuentaPunto(puntos,s,r.state,x);
    if(r.state.cuotaAlias!==s.cuotaAlias) puntos.push(punto("as_p_aprende",txt("as_p_aprende_cuota",{comercio:nombreDe(x),deuda:d.name||""})));
    return propone("cuota",{expenseId:x.id,debtId:d.id},puntos);
  }
  // La app ya pregunta con su propia tarjeta: la propuesta solo dice cuál abrir, sin doble pregunta.
  function traspaso(s, x, efectivo){
    const v={cargo:cargoTxt(x)};
    if(x.category==="traspaso"||traspasoPropioDerivado(x,s)) return no("as_ya_traspaso",v,true);
    if(efectivo) return canRecognizeWithdrawal(x,s)?propone("traspaso",{expenseId:x.id,modo:"efectivo"},[],{tarjetaPropia:true}):no("as_efectivo_no",v);
    return ownTransferPlan(s,x)?propone("traspaso",{expenseId:x.id,modo:"propio"},[],{tarjetaPropia:true}):no("as_traspaso_sin_pareja",v);
  }
  function explicar(s, x){
    const b=expenseBucket(x,s), ent=expenseBankOf(x), v={cargo:cargoTxt(x),banco:ent?entOf(ent).label:""};
    if(b==="recibo") v.recibo=cargoDeRecibo(x,s).name||"";
    if(b==="deuda") v.deuda=((s.debts||[]).find(function(d){ return d&&d.id===x.debtId; })||{}).name||"";
    if(b==="neutra") v.cat=catName(CAT_NEUTRAS[x.category]?x.category:"traspaso");
    return dice("as_porque_"+(b==="cuenta"&&!ent?"cuenta_mano":b),v);
  }

  /* ---------- Elegir entre candidatos ---------- */
  // pares: [{x, r, nombre}]. Lo firme («ya está», «dijiste que no») cierra ESE cargo, no los demás.
  function decide(pares){
    const cerrados=new Set(pares.filter(function(p){ return p.r.firme; }).map(function(p){ return p.x.id; }));
    const si=pares.filter(function(p){ return p.r.propuesta&&!cerrados.has(p.x.id); });
    if(si.length===1) return {propuesta:si[0].r.propuesta};
    if(si.length>MAX_OPCIONES) return dice("as_demasiados",{n:si.length});
    if(si.length) return {frase:txt("as_cual"), opciones:si.map(function(p){ return {etiqueta:cargoTxt(p.x)+(p.nombre?" → "+p.nombre:""),respuesta:{propuesta:p.r.propuesta}}; })};
    const mal=pares.find(function(p){ return p.r.firme; })||pares[0];
    return {frase:mal.r.frase};
  }

  /* ---------- Las lecturas ---------- */
  const PREGUNTA_AYUDA=/^[\s¿¡]*(como|donde|cuando|cual|quien|que|puedo|hay|how|where|when|which|who|what|can i|com|on|quan|quin|quina|qui|puc)\b/;
  const POR_QUE=/\b(por que|porque|why|per que)\b/, CONTAR=/\b(cuenta|cuentan|conto|contado|suma|count|counts|counted|counting|compta|compten|comptat)\b/;
  const RUIDO_PORQUE=lista("porque why no not does do did is es esta gastado presupuesto budget spent pressupost gastat");
  const BUSCAR=/^[\s¿¡]*(busca|buscar|buscame|encuentra|muestra|muestrame|ensena|ensename|lista|find|search|show|list|cerca|troba|mostra|mostra m|ensenya|ensenya m|cuanto (?:he |me he )?(?:gastado|gaste|pagado|pague)|how much (?:have i |did i |i )?(?:spent|spend|paid|pay)|quant (?:he |m he )?(?:gastat|pagat))\b/;
  const RELLENO_BUSCAR=lista("todo todos todas tot tots totes all compras");
  const utiles=function(toks){ return toks.filter(function(w){ return w[0]!=="#"&&w!=="|"&&!VACIAS.has(w)&&!ENLACE.has(w)&&!NOMBRE_CARGO.has(w); }); };

  function porQue(s, f, ahora){
    const ws=utiles(f.toks).filter(function(w){ return !RUIDO_PORQUE.has(w)&&!CONTAR.test(w); }), cita=f.nums.length+f.fechas.length>0;
    if(f.mala) return dice("as_no_fecha");
    if(!cita&&!ws.length) return f.toks.some(function(w){ return NOMBRE_CARGO.has(w); })?dice("as_que_cargo"):null;
    const r=busca(vivos(s,ahora,f.fechas.length>0,true),{nums:f.nums,fechas:f.fechas,palabras:ws});
    if(r.sobran.length) return cita?dice("as_no_palabra",{x:r.sobran[0]}):null;
    if(!r.filas.length) return dice("as_no_cargo");
    if(r.filas.length===1) return explicar(s,r.filas[0]);
    if(r.filas.length>MAX_OPCIONES) return dice("as_demasiados",{n:r.filas.length});
    return {frase:txt("as_cual"), opciones:r.filas.map(function(x){ return {etiqueta:cargoTxt(x),respuesta:explicar(s,x)}; })};
  }
  function buscar(s, f, ahora, verbo){
    const quita=new Set(palabras(verbo)), ws=utiles(f.toks.filter(function(w){ return !quita.has(w)&&!RELLENO_BUSCAR.has(w); }));
    // «Cuánto he gastado este mes» lo contesta Inicio con su cifra; otra suma aquí la contradiría.
    if(!ws.length&&!f.nums.length) return null;
    const todas=vivos(s,ahora,true), porTexto=busca(todas,{nums:f.nums,fechas:f.fechas,palabras:ws});
    let filas=porTexto.sobran.length?[]:porTexto.filas;
    const cat=ws.length?categoriaEn(ws,nombresDeCategoria(),true):null;
    if(cat&&cat.usa.length===ws.length){
      const ya=new Set(filas);
      filas=filas.concat(busca(todas.filter(function(x){ return x.category===cat.id&&!ya.has(x); }),{nums:f.nums,fechas:f.fechas,palabras:[]}).filas)
        .sort(function(a,b){ return msDia(b.date)-msDia(a.date); });
    }
    // «Muéstrame el tema oscuro» no es buscar un movimiento: que conteste la ayuda.
    if(!filas.length) return f.nums.length||f.fechas.length||f.toks.some(function(w){ return NOMBRE_CARGO.has(w); })||/^(cuanto|how|quant)/.test(verbo)?dice("as_buscar_nada"):null;
    let sale=0, entra=0; filas.forEach(function(x){ const c=Math.round(Number(x.amount)*100); if(c>0) sale+=c; else entra-=c; });
    return {frase:txt(entra?(sale?"as_buscar_ambas":"as_buscar_entra"):"as_buscar_sale",{n:filas.length,sale:eur(sale/100),entra:eur(entra/100)}),
      filas:filas.slice(0,20).map(function(x){ return {id:x.id,texto:cargoTxt(x),entra:Number(x.amount)<0}; }), total:filas.length};
  }

  /* ---------- Las órdenes ---------- */
  const PRESTAMO=/\b(me (?:lo |la |los )?(?:ha |han )?prest(?:o|aron|ado)|prestamo recibido|lent (?:it to )?me|(?:ha|va|han|van) (?:deixar|prestar|deixat|prestat)|prestec rebut)\b/;
  const LIQUIDACION=/\b(liquidacion|liquidacio|(?:credit )?card (?:settlement|bill))\b/;
  const META=/\b(aportacion|aportacio|(?:la|mi|el|my|the|a) (?:meta|goal|objectiu))\b/;
  const BORRAR=/\b(borra|borrar|borralo|borrame|elimina|eliminar|quita|quitar|delete|remove|erase|esborra|esborrar|treu)\b/;
  const CREAR=/^[\s¿¡]*(?:crea|crear|creame|anade|anademe|nuevo|nueva|create|add|new|afegeix|nou|nova)\s+(?:un |una |a |an |el |la )?(?:nuevo |nueva |new |nou |nova )?(recibo|bill|rebut)\b/;
  const NEGADA=/\b(no|not|nunca|never|mai|tampoco|tampoc|ni|cancela|cancel)\b/;
  const ENTRE_MIS=/\btransferencia entre (?:mis|les meves)\b/;

  // Qué nombra un trozo de la frase: recibos, deudas o categoría. → {destinos, usa}.
  function destinosDe(s, p, nombres, que){
    if(que.cuota){
      const d=porNombre(s.debts,p), sola=p.some(function(w){ return CUOTA.has(w); })&&!utiles(p).some(function(w){ return !CUOTA.has(w); });
      const ds=d.cosas.length?d.cosas:sola?(s.debts||[]).filter(function(o){ return o&&o.id; }):[];
      return {destinos:ds.map(function(o){ return {tipo:"deuda",d:o}; }), usa:d.usa};
    }
    const c=categoriaEn(p,nombres,que.categoria); let destinos=[], usa=[], dicho=null;
    if(!que.categoria){
      const r=porNombre(s.fixed,p), d=que.recibo?{cosas:[],usa:[]}:porNombre(s.debts,p);
      if(r.cosas.length){ destinos=r.cosas; usa=r.usa; dicho=r.usa; }
      else if(c){ destinos=(s.fixed||[]).filter(function(o){ return o&&o.id&&catDeRecibo(o)===c.id; }); if(destinos.length) usa=c.usa; }
      destinos=destinos.map(function(o){ return {tipo:"recibo",f:o,dicho:dicho}; }).concat(d.cosas.map(function(o){ return {tipo:"deuda",d:o}; }));
      usa=usa.concat(d.usa);
    }
    // «Es agua» puede ser el recibo o la categoría; «ya llegó el agua», solo el recibo.
    if(c&&(que.categoria||!que.llego&&!que.recibo)){ destinos.push({tipo:"cat",id:c.id}); usa=usa.concat(c.usa); }
    return {destinos:destinos, usa:usa};
  }
  function orden(s, f, ahora){
    const toks=f.toks, hay=function(set){ return toks.some(function(w){ return set.has(w); }); };
    const copulas=toks.filter(function(w){ return COPULA.has(w); }).length, verbo=hay(VERBO), llego=hay(LLEGO);
    const cita=f.nums.length+f.fechas.length>0, ref=cita||hay(NOMBRE_CARGO);
    if(ref&&BORRAR.test(f.plano)) return dice("as_fuera");
    if(ref&&(PRESTAMO.test(f.plano)||LIQUIDACION.test(f.plano)||(copulas||verbo)&&META.test(f.plano))) return dice("as_fuera");
    if(!copulas&&!verbo&&!llego) return null;
    const efectivo=ref&&hay(EFECTIVO), esTraspaso=hay(TRASPASO)||ENTRE_MIS.test(f.plano)||efectivo;

    // A un lado el cargo y al otro lo que es. Manda el último trozo que nombra algo.
    const trozos=[[]]; toks.forEach(function(w){ if(w==="|"||COPULA.has(w)||ENLACE.has(w)) trozos.push([]); else trozos[trozos.length-1].push(w); });
    let destinos=[], usa=[], cual=-1;
    if(esTraspaso){
      cual=trozos.findIndex(function(p){ return p.some(function(w){ return TRASPASO.has(w)||EFECTIVO.has(w)||w==="transferencia"; }); });
      destinos=[{tipo:"traspaso"}]; usa=["transferencia"];
    } else {
      const nombres=nombresDeCategoria(), que={cuota:hay(CUOTA),categoria:hay(EXPLICITA),recibo:hay(RECIBO),llego:llego};
      for(let i=trozos.length-1;i>=0&&!destinos.length;i--){ const d=destinosDe(s,trozos[i],nombres,que); if(d.destinos.length){ destinos=d.destinos; usa=d.usa; cual=i; } }
    }
    const negada=NEGADA.test(f.plano);
    if(!destinos.length) return cita&&(copulas||verbo)?dice(negada?"as_negacion":"as_no_destino"):null;
    const delLado=[].concat.apply([],trozos.filter(function(_,i){ return i!==cual; })), alli=trozos[cual];
    const sabidas=[VACIAS,NOMBRE_CARGO,VERBO,LLEGO,EXPLICITA,RECIBO,CUOTA,TRASPASO,EFECTIVO];
    const libres=function(ts){ return ts.filter(function(w){ return w[0]!=="#"&&!sabidas.some(function(l){ return l.has(w); }); }); };
    const fuera=libres(delLado), dentro=libres(alli).filter(function(w){ return usa.indexOf(w)<0; });
    const soloRecibos=destinos.every(function(d){ return d.tipo==="recibo"; });
    // Sin cargo a la vista («¿es seguro…?», «la piscina es cara») no es una orden: contesta la ayuda.
    if(!ref&&!(llego&&soloRecibos)&&!(verbo&&fuera.length)) return null;
    if(negada) return dice("as_negacion");
    if(f.mala) return dice("as_no_fecha");
    if(copulas>1||f.fechas.length>1) return dice("as_una");

    // El importe del lado del recibo es del recibo («…es la piscina de 40»), salvo que no haya otro cargo dicho.
    const saca=function(ts){ return ts.filter(function(w){ return w.indexOf("#n")===0; }).map(function(w){ return f.nums[+w.slice(2)]; }); };
    const nF=saca(delLado), nD=saca(alli), cargoDicho=delLado.some(function(w){ return w[0]==="#"||NOMBRE_CARGO.has(w); })||fuera.length>0;
    const delCargo=cargoDicho?nF:nD, delRecibo=cargoDicho?nD:[];
    if(delCargo.length>1||delRecibo.length>1||delRecibo.length&&!destinos.some(function(d){ return d.tipo==="recibo"; })) return dice("as_una");
    if(delRecibo.length){
      const h=new Date(ahora);
      destinos=destinos.filter(function(d){ return d.tipo==="recibo"&&(casaNum(delRecibo[0],importeRecibo(d.f,h.getMonth()+1,h.getFullYear()))||casaNum(delRecibo[0],d.f.amount)); });
      if(!destinos.length) return dice("as_no_recibo");
    }
    if(dentro.length) return dice("as_no_palabra",{x:dentro[0]});

    const sinCita=!delCargo.length&&!f.fechas.length&&!fuera.length;
    if(sinCita&&!soloRecibos&&!delRecibo.length) return dice("as_que_cargo");
    const hallado=busca(vivos(s,ahora,f.fechas.length>0),{nums:delCargo,fechas:f.fechas,palabras:fuera});
    if(hallado.sobran.length) return dice("as_no_palabra",{x:hallado.sobran[0]});
    const filas=hallado.filas.filter(function(x){ return Number(x.amount)>0; });
    if(!sinCita&&filas.length>20) return dice("as_demasiados",{n:filas.length});
    const pares=[];
    filas.forEach(function(x){
      const t0=mesDe(x,ahora), rs=destinos.filter(function(d){ return d.tipo==="recibo"; });
      // Homónimos: si el importe del cargo es el de uno solo de ellos, es ese.
      const igual=rs.length>1?rs.filter(function(d){ return centimosRedondeo(importeRecibo(d.f,t0.m,t0.y),x.amount); }):[];
      destinos.forEach(function(d){
        if(igual.length===1&&d.tipo==="recibo"&&d!==igual[0]) return;
        // Sin decir qué cargo, solo vale el que lleva lo que él nombró: otra palabra en común
        // («COMUNIDAD», la ciudad) o un importe parecido sería adivinar.
        if(sinCita&&!(recNameMatch(d.f.name,x.obName||x.merchant)&&(!d.dicho||d.dicho.some(function(w){ const b=palabrasDe(x); return iguales(w).some(function(q){ return b.has(q); }); })))) return;
        if(d.tipo==="recibo") pares.push({x:x,r:enlazar(s,x,d.f,ahora),nombre:reciboTxt(d.f,t0.m,t0.y)});
        else if(d.tipo==="deuda") pares.push({x:x,r:cuota(s,x,d.d),nombre:d.d.name||""});
        else if(d.tipo==="cat") pares.push({x:x,r:recategorizar(s,x,d.id),nombre:catName(d.id)});
        else pares.push({x:x,r:traspaso(s,x,efectivo),nombre:""});
      });
    });
    if(!pares.length) return dice(sinCita?"as_que_cargo":"as_no_cargo");
    return decide(pares);
  }

  /* PATRIMONIO O TOTAL DE LAS CUENTAS (22/12/2026): si un banco no ha dado su saldo, se dice con la misma
     frase que Inicio y no se da cifra. Con todo leído contesta la ayuda, como siempre. «Cuánto tengo»
     solo vale si la frase acaba ahí o en «total», «cuentas» o «banco»: «cuánto tengo que pagar» es otra cosa. */
  const TOTAL=/\b(?:patrimonio?|net worth|total balance|(?:saldo|balance) total)\b|\b(?:saldos?|balances?|total|suma|sum)\b.*\b(?:cuentas|comptes|accounts)\b/;
  const CUANTO=/\b(?:cuanto(?: dinero)? (?:tengo|hay)|quants?(?: diners)? (?:tinc|hi ha)|how much(?: money)? (?:do i have|have i got|is there))(?: ahora| ara| now)?(?: (?:en|in|a|al|als|entre)(?: (?:el|la|los|las|els|les|mi|mis|meus|the|my|all|todos|todas|tots|totes))*(?: (?:total|todo|tot|bancos?|bancs?|banks?|cuentas?|comptes?|accounts?))){0,2}[\s?!.]*$/;
  function faltaSaldo(q, f, estado){
    if(f.nums.length||!(TOTAL.test(q)||CUANTO.test(q))||/\b(?:impuestos?|impost(?:os)?|tax(?:es)?)\b/.test(q)) return null;
    const falta=saldosFaltaTexto({sinLeer:saldosSinLeer(estado)});
    return falta?{frase:{s:falta}}:null;
  }

  /* ---------- Crear deuda y crear meta (es, en, ca; escritas o dictadas) ---------- */
  // Textos solo del asistente: van en public/asistente.js para no engordar public/index.html.
  if(typeof LANG!=="undefined"){
    Object.assign(LANG.es||{},{
      as_p_importe:"Importe total",as_p_cuota:"Cuota al mes",as_p_plazo:"Plazo",as_p_dia:"Día de cobro",
      as_p_interes:"Interés (TIN)",as_p_cuenta:"Cuenta",as_p_meta:"Meta",as_p_objetivo:"Objetivo",
      as_p_fecha:"Fecha objetivo",as_p_al_mes:"Al mes",as_p_ahorrado:"Ya ahorrado",
      as_meses_n:"{n} meses",as_dia_n:"Día {n}",as_cancelado:"Cancelado. No he creado nada.",
      as_cd_nombre:"¿Cómo quieres llamar a esta deuda? (p. ej. Préstamo coche o Mi hermano)",
      as_cd_importe:"¿Cuánto debes en total por «{nombre}»?",
      as_cd_cuota:"¿Cuánto pagas al mes por «{nombre}» o en cuántos meses?",
      as_cm_nombre:"¿Para qué es esta meta? (p. ej. Viaje o Coche)",
      as_cm_objetivo:"¿Cuánto quieres ahorrar en total para «{nombre}»?",
      as_mal_importe:"No he entendido ese importe. Escríbelo en euros, por ejemplo 3.000 o 125,50.",
      as_mal_cuota:"No he entendido la cuota ni el plazo. Dime cuánto pagas al mes (p. ej. 100 €) o en cuántos meses (p. ej. 24 meses).",
      as_mal_nombre:"Dime un nombre corto para identificarla.",
      as_p_cambio:"Cambio",as_sin_cambio:"No tengo el cambio de esa moneda. Dime los importes en euros."
    });
    Object.assign(LANG.en||{},{
      as_p_importe:"Total amount",as_p_cuota:"Monthly payment",as_p_plazo:"Term",as_p_dia:"Charge day",
      as_p_interes:"Interest (APR)",as_p_cuenta:"Account",as_p_meta:"Goal",as_p_objetivo:"Target",
      as_p_fecha:"Target date",as_p_al_mes:"Per month",as_p_ahorrado:"Already saved",
      as_meses_n:"{n} months",as_dia_n:"Day {n}",as_cancelado:"Cancelled. Nothing created.",
      as_cd_nombre:"What should we name this debt? (e.g. Car loan or My brother)",
      as_cd_importe:"How much do you owe in total for “{nombre}”?",
      as_cd_cuota:"What is the monthly payment for “{nombre}”, or how many months?",
      as_cm_nombre:"What is this goal for? (e.g. Trip or Car)",
      as_cm_objetivo:"How much do you want to save in total for “{nombre}”?",
      as_mal_importe:"I couldn't read that amount. Enter it in euros, e.g. 3,000 or 125.50.",
      as_mal_cuota:"I couldn't read the payment or term. Tell me the monthly amount (e.g. 100 €) or the number of months (e.g. 24 months).",
      as_mal_nombre:"Give me a short name for it.",
      as_p_cambio:"Exchange",as_sin_cambio:"I don't have the rate for that currency. Tell me the amounts in euros."
    });
    Object.assign(LANG.ca||{},{
      as_p_importe:"Import total",as_p_cuota:"Quota al mes",as_p_plazo:"Termini",as_p_dia:"Dia de cobrament",
      as_p_interes:"Interès (TIN)",as_p_cuenta:"Compte",as_p_meta:"Meta",as_p_objetivo:"Objectiu",
      as_p_fecha:"Data objectiu",as_p_al_mes:"Al mes",as_p_ahorrado:"Ja estalviat",
      as_meses_n:"{n} mesos",as_dia_n:"Dia {n}",as_cancelado:"Cancel·lat. No he creat res.",
      as_cd_nombre:"Com vols anomenar aquest deute? (p. ex. Préstec cotxe o El meu germà)",
      as_cd_importe:"Quant deus en total per «{nombre}»?",
      as_cd_cuota:"Quant pagues al mes per «{nombre}» o en quants mesos?",
      as_cm_nombre:"Per a què és aquesta meta? (p. ex. Viatge o Cotxe)",
      as_cm_objetivo:"Quant vols estalviar en total per a «{nombre}»?",
      as_mal_importe:"No he entès aquest import. Escriu-lo en euros, per exemple 3.000 o 125,50.",
      as_mal_cuota:"No he entès la quota ni el termini. Digues-me quant pagues al mes (p. ex. 100 €) o en quants mesos (p. ex. 24 mesos).",
      as_mal_nombre:"Digues-me un nom curt per identificar-la.",
      as_p_cambio:"Canvi",as_sin_cambio:"No tinc el canvi d'aquesta moneda. Digues-me els imports en euros."
    });
  }

  // Quitar solo diacríticos mantiene índice 1 a 1 con el texto original para conservar tildes en el nombre.
  const plano1a1=function(s){ return String(s||"").normalize("NFC").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase(); };
  const cap1=function(s){ return s?s.charAt(0).toUpperCase()+s.slice(1):""; };
  const CANCELAR_RE=/^[\s¿¡]*(?:cancelar|cancela|cancel|cancel[· ]?lar|cancel[· ]?la|salir|surt|exit|stop|nada|res|nothing|dejalo|olvidalo|no|no gracias|no thanks|no gracies)[\s?!.]*$/;
  const PREGUNTA_REAL=/^[\s¿¡]*(?:como|donde|cuando|cuanto|cuanta|cuantos|cuantas|cual|quien|que|por que|how|where|when|which|who|what|why|com|on|quan|quant|quanta|quants|quantes|quin|quina|qui|per que)\b/;
  const MODAL_PREF="(?:(?:hola|oye|hey|hi|por favor|please|si us plau)[\\s,]+)*"+
    "(?:(?:(?:me|em)\\s+)?(?:puedes|podrias|podria|puedo|quiero|quisiera|necesito|voy a|me gustaria|pots|podries|puc|vull|voldria|necessito)|"+
    "(?:can i|can you|could i|could you|i want to|i would like to|i d like to|let s))?\\s*";
  const VERBO_ALTA="(?:crea|crear|creame|anade|anadir|anademe|agrega|agregar|agregame|apunta|apuntar|apuntame|registra|registrar|registrame|pon|poner|ponme|mete|meter|meteme|dar de alta|nuevo|nueva|create|add|new|record|register|log|afegeix|afegir|afegeix[- ]me|crea[- ]?m|nou|nova|posa|posar|posa[- ]?m|apunta[- ]?m)";
  const ART_OPT="(?:(?:me|m|un|una|a|an|el|la|mi|my|el meu|la meva)\\s+)?(?:(?:nuevo|nueva|new|nou|nova)\\s+)?";
  // Se buscan sobre el texto con las cantidades ya marcadas (`cantidades`): «add a 5k debt», «crea 3 mil euros de deuda».
  const CON_CANTIDAD="(?:[\\uE000-\\uE7FF]\\uF000*\\s+(?:(?:de|d['’]|of)\\s*)?)?";
  const RE_ALTA_DEUDA=new RegExp("^[\\s¿¡]*"+MODAL_PREF+VERBO_ALTA+"\\s+"+ART_OPT+CON_CANTIDAD+"(?:deuda|prestamo|credito|hipoteca|financiacion|debt|loan|mortgage|credit|deute|prestec|hipoteca)\\b");
  const RE_ALTA_META=new RegExp("^[\\s¿¡]*"+MODAL_PREF+VERBO_ALTA+"\\s+"+ART_OPT+CON_CANTIDAD+"(?:meta(?:\\s+(?:de\\s+ahorro|d['’\\s]+estalvi))?|objetivo(?:\\s+de\\s+ahorro)?|hucha|goal|savings?\\s+goal|objectiu(?:\\s+d['’\\s]+estalvi)?|guardiola)\\b");
  const RE_AHORRAR=new RegExp("^[\\s¿¡]*"+MODAL_PREF+"(?:ahorrar|save(?:\\s+up)?|estalviar)\\b");
  const RE_NEG_ALTA=/\b(?:no|not|dont|don t|do not|never|nunca|mai|tampoco|tampoc|ni)\b/;

  function limpiaNombre(orig, mask){
    // Conserva los caracteres originales donde `mask` no se borró.
    let s="";
    for(let i=0;i<orig.length;i++) s+=mask[i]===" "?" ":orig[i];
    s=s.replace(/(\d)[.,](?=\d)/g,"$1\u0001").replace(/[¿¡?!,;:.()\[\]{}€]+/g," ").replace(/\u0001/g,".").replace(/\s+/g," ").trim();
    // Quita conectores iniciales («con mi hermano» → «Mi hermano», «para un viaje» → «Viaje»).
    for(let k=0;k<4;k++){
      const prev=s;
      s=s.replace(/^(?:con|para|por|de|del|a|al|en|y|e|o|le|debo|que|pagando|pago|with|paying|for|to|from|of|about|named|called|llamada|llamado|amb|per a|per al|per|pel|pels|i|pagant|anomenat|anomenada)\s+/i,"");
      s=s.replace(/^(?:un|una|unos|unas|a|an)\s+/i,"");
      s=s.replace(/\s+(?:de|del|para|con|en|a|al|y|e|por|for|with|in|of|to|and|at|by|on|amb|per|per a|i|le|li|debo|dec|owe|pagando|pago|pagant|paying|pay|cuotas?|quotes|quotas?|ahorrando|aportando|saving|estalviant|me quedan?|em queden?|unos|unas|uns|about|around|casi|cada mes|al mes|que)$/i,"");
      if(s===prev) break;
    }
    s=s.trim();
    if(!s||!/[a-zA-Z0-9\u00C0-\u024F]/.test(s)) return "";
    // «iPhone 16» ya va bien escrito: no es «IPhone 16».
    return /^[a-z][A-Z]/.test(s)?s.slice(0,80):cap1(s.slice(0,80));
  }
  function mesFuturo(mNum, yStr, ahora){
    const hoy=new Date(ahora), Y=hoy.getFullYear(), M=hoy.getMonth()+1;
    const y=yStr?+yStr:(mNum>=M?Y:Y+1);
    return y+"-"+String(mNum).padStart(2,"0");
  }
  /* LEER CANTIDADES (29/12/2026). El importe era el PRIMER número suelto de la frase: «3 mil euros» creaba
     una deuda de 3 €, «Coche 2019 de 8.000 €» una de 2.019 € y «1.000 dólares» una de 1.000 €. Ahora cada
     cantidad, escrita o dictada («tres mil», «5k», «$1,000»), se cambia por una marca del mismo largo que
     recuerda su valor y su moneda; así las posiciones siguen casando con el texto y lo que no era un
     importe (el 2019, el 16) se queda en el nombre. Con dos lecturas posibles no se elige: se pregunta. */
  const TK="([\\uE000-\\uE7FF])\\uF000*";
  const lexico=function(s){ const m={}; s.split(" ").forEach(function(x){ const a=x.split(":"); a[0].split(",").forEach(function(w){ m[w]=+a[1]; }); }); return m; };
  const UNIDAD=lexico("un,una,uno,one:1 dos,dues,two:2 tres,three:3 cuatro,quatre,four:4 cinco,cinc,five:5 seis,sis,six:6 siete,set,seven:7 ocho,vuit,eight:8 nueve,nou,nine:9");
  const HASTA29=lexico("diez,deu,ten:10 once,onze,eleven:11 doce,dotze,twelve:12 trece,tretze,thirteen:13 catorce,catorze,fourteen:14 quince,quinze,fifteen:15 dieciseis,setze,sixteen:16 diecisiete,disset,seventeen:17 dieciocho,divuit,eighteen:18 diecinueve,dinou,nineteen:19 veintiuno,veintiun,veintiuna:21 veintidos:22 veintitres:23 veinticuatro:24 veinticinco:25 veintiseis:26 veintisiete:27 veintiocho:28 veintinueve:29");
  const DECENA=lexico("veinte,vint,twenty:20 treinta,trenta,thirty:30 cuarenta,quaranta,forty:40 cincuenta,cinquanta,fifty:50 sesenta,seixanta,sixty:60 setenta,setanta,seventy:70 ochenta,vuitanta,eighty:80 noventa,noranta,ninety:90");
  const CENTENA=lexico("cien,ciento,cent:100 doscientos,doscientas:200 trescientos,trescientas:300 cuatrocientos,cuatrocientas:400 quinientos,quinientas:500 seiscientos,seiscientas:600 setecientos,setecientas:700 ochocientos,ochocientas:800 novecientos,novecientas:900");
  const ARTICULO=lista("un una uno one"), CIENTO_CA=lista("dos dues tres quatre cinc sis set vuit nou"), MILLON=/^(?:millon|millones|millions?|milio|milions)$/;
  const toma=function(re,p,i){ re.lastIndex=i; return re.exec(p); };
  // «tres mil quinientos», «one hundred and fifty», «vint-i-cinc» → {n,fin,mil,comp,una}. null: ahí no empieza un número.
  function numeroEnPalabras(p, i){
    let j=i, tot=0, c=0, ult="", n=0, antes="", tras=false, mil=false, comp=false, sola="";
    for(;;){
      let k=j, con="";
      if(n){
        const sep=toma(/\s*-\s*|\s+/y,p,k); if(!sep) break; k+=sep[0].length;
        const y=toma(/(y|i|and)(?:\s*-\s*|\s+)/y,p,k); if(y){ con=y[1]; k+=y[0].length; }
        if(con&&!(con==="and"?ult==="C"||ult==="K":ult==="D")) break;
      }
      const m=toma(/[a-z]+/y,p,k); if(!m) break;
      let w=m[0]; const libre=!ult||ult==="C"||ult==="K"||ult==="M";
      if(w==="a"&&!n&&toma(/a\s+(?:hundred|thousand|million)\b/y,p,k)) w="one";
      if(con&&!(w in UNIDAD||w in HASTA29||w in DECENA)) break;
      if((w==="cero"||w==="zero")&&!n){ return {n:0,fin:k+w.length,mil:false,comp:false,una:w}; }
      if(w in UNIDAD&&(libre||ult==="D")){ c+=UNIDAD[w]; ult="U"; }
      else if(w in HASTA29&&libre){ c+=HASTA29[w]; ult="T"; }
      else if(w in DECENA&&libre){ c+=DECENA[w]; ult="D"; }
      else if(w in CENTENA&&(!ult||ult==="K"||ult==="M")){ c+=CENTENA[w]; ult="C"; }
      else if((w==="hundred"&&(ult==="U"||ult==="T")||w==="cents"&&ult==="U"&&CIENTO_CA.has(antes))&&c<100){ c*=100; ult="C"; }
      else if((w==="mil"||w==="thousand"&&ult)&&!mil&&ult!=="M"){ tot+=(c||1)*1000; c=0; ult="K"; mil=true; }
      else if(MILLON.test(w)&&ult&&ult!=="K"&&ult!=="M"&&!mil){ tot=(c||1)*1e6; c=0; ult="M"; mil=true; }
      else break;
      if(tras) comp=true;
      if(ult==="K"||ult==="M") tras=true;
      antes=w; n++; sola=n===1?w:""; j=k+m[0].length;
    }
    return n?{n:tot+c,fin:j,mil:mil,comp:comp,una:sola,millon:tot>=1e6}:null;
  }
  // Sin tipo guardado (`XXX`: pesos, liras, pesetas… no se sabe cuál) no se convierte: se pregunta en euros.
  const MONEDAS=[["CAD","(?:canadian\\s+dollars?|dolar(?:e?s)?\\s+canadi[a-z]+|cad)\\b"],["AUD","(?:australian\\s+dollars?|dolar(?:e?s)?\\s+australi[a-z]+|aud)\\b"],
    ["MXN","(?:mxn|mexican\\s+pesos?|pesos?\\s+mexican[a-z]+)\\b"],["TRY","(?:turkish\\s+liras?|liras?\\s+turcas?|lir(?:a|es)\\s+turc?qu?[a-z]+)\\b"],
    ["XXX","(?:(?:hong\\s+kong|new\\s+zealand|singapore)\\s+dollars?|dol(?:lars?|ar(?:e?s)?)\\s+(?:de\\s+)?(?:hong|singap|neoz|nueva)[a-z]*|pesos?|pesetas?|pessetes?|ptas?|liras?|lires?|reales|reais|rublos?|rubles?|coronas?|corones|kron[a-z]+|bitcoins?|btc|eth|ars|cop|clp)\\b"],
    ["EUR","€|(?:euros?|eur)\\b"],["USD","(?:us\\s*)?\\$|(?:usd|(?:us\\s+|american\\s+)?dollars?|dolar(?:e?s)?(?:\\s+(?:american[a-z]*|estadounidenses))?|bucks?)\\b"],
    ["GBP","£|(?:gbp|(?:british\\s+)?pounds?(?:\\s+sterling)?|libras?(?:\\s+esterlinas?)?|lliur(?:a|es)(?:\\s+esterlin(?:a|es))?|quid)\\b"],
    ["CHF","(?:chf|(?:swiss\\s+)?francs?(?:\\s+suissos?)?|francos?(?:\\s+suizos?)?)\\b"],["JPY","¥|(?:jpy|yen(?:e?s)?|iens?)\\b"],
    ["PLN","(?:pln|zlotys?)\\b"],["CNY","(?:cny|yuan(?:e?s)?)\\b"],["INR","(?:inr|rupias?|rupees?)\\b"],["SEK","sek\\b"],["NOK","nok\\b"],["DKK","dkk\\b"],["BRL","brl\\b"],["CZK","czk\\b"]]
    .map(function(m){ return [m[0],new RegExp("\\s*(?:"+m[1]+")","y")]; });
  function monedaEn(p, i){
    for(let k=0;k<MONEDAS.length;k++){ const m=toma(MONEDAS[k][1],p,i); if(m) return {cur:MONEDAS[k][0],fin:i+m[0].length}; }
    return null;
  }
  const U_MES="(?:meses|mesos|months?|mes)", U_ANO="(?:anos?|anys?|years?|yrs?)";
  const U_CUOTA="(?:cuotas?|quotes|quotas?|instal+ments?|pagos?|pagaments?|payments?|plazos?|terminis?|letras?|lletres|mensualidad(?:es)?|mensualitats?)";
  const AL_MES="(?:\\/\\s*(?:mes|month|mo|m)|(?:al|cada|por|per|a|each|every)\\s+(?:mes|month)|mensual(?:e?s)?|monthly|(?:de|en)\\s+(?:cuota|quota)(?:\\s+mensual)?|(?:cada\\s+una|cadascuna|each|(?:por|cada|per)\\s+(?:cuota|quota|instal+ment|payment)))\\b";
  const OTRO_RITMO="(?:\\/\\s*(?:ano|any|year|semana|setmana|week|dia|day)|(?:al|cada|por|per|a|each|every|a\\s+la|per\\s+a)\\s+(?:ano|any|year|semana|setmana|week|dia|day|quincena|trimestre|quarter|fortnight)|l\\s*['’]?\\s*any|anual(?:e?s)?|yearly|annually|semanal(?:es)?|setmanals?|weekly|daily|trimestral(?:e?s)?|quarterly)\\b";
  // Una palabra suelta pequeña («dos hermanos», «un deute nou», «set») casi nunca es una cantidad: solo si algo lo dice.
  const TRAS_CHICO=new RegExp("^\\s*(?:%|(?:"+U_MES+"|"+U_ANO+"|"+U_CUOTA+")\\b|"+AL_MES+")");
  const ANTE_CHICO=/(?:^|[^a-z])(?:dia|day|cuota|quota|interes(?:os|es)?|interest|tae|tin|pago|pagando|paying|pagant)\s+(?:de\s+|del\s+|of\s+)?$/;
  function leeCantidad(p, i){
    const ant=i?p[i-1]:" ";
    if(/[a-z0-9ºª]/.test(ant)||/[-\/:]/.test(ant)&&(ant==="/"?/[a-z0-9]/:ant==="-"?/[a-z]/:/\d/).test(p[i-2]||"")) return null;
    let j=i, neg=false, cur=null, n=null, raw="", pal=null, mil=0, comp=false, medio=false, ord=false, m;
    if((m=toma(/[-−–+](?=[\d€$£¥])/y,p,j))&&/[\s(,:]/.test(ant)||(m=toma(/(?:menos|minus|menys)\s+/y,p,j))&&!/\bo\s+$/.test(p.slice(0,i))){ neg=true; j+=m[0].length; }
    if((m=toma(/(?:us\s*)?[€$£¥]\s*(?=\d)|(?:eur|usd|gbp|chf|jpy|cad|aud)\s+(?=\d)/y,p,j))){ cur=monedaEn(p,j).cur; j+=m[0].length; }
    // «3 000 €» son tres mil; «iPhone 16 900 €» no se junta.
    if((m=toma(/\d{1,3}(?: 0\d\d)+(?!\d|\.\d|,\d{3})(?:,\d{1,2})?/y,p,j)||toma(/\d(?:[.,'’]?\d)*/y,p,j))){
      raw=m[0]; j+=raw.length; n=importeLeido(raw);
      const pegado=p.slice(j);
      if((m=/^(?:st|nd|rd|th)\b/.exec(pegado))){ ord=true; j+=m[0].length; }
      else if(/^[a-z0-9ºª]/.test(pegado)&&!/^(?:k|mil|euros?|eur|usd|gbp|chf|mes|meses|mesos)\b/.test(pegado)||/^[\/:]\s?\d/.test(pegado)) return null;
    } else if((m=toma(/(?:medio\s+millon|mig\s+milio|half\s+a\s+million)\b/y,p,j))){
      pal={una:""}; n=5e5; mil=1e6; comp=true; j+=m[0].length;
    } else {
      pal=numeroEnPalabras(p,j); if(!pal) return null;
      n=pal.n; j=pal.fin; comp=pal.comp; mil=pal.mil?(pal.millon?1e6:1000):0;
    }
    if(!ord){
      // «dos coma cinco», «3 point 5».
      if(!mil&&(m=toma(/\s+(?:coma|punto|punt|point)\s+/y,p,j))){
        const d=toma(/\d{1,2}(?![\d.,a-z])/y,p,j+m[0].length), w=d?null:numeroEnPalabras(p,j+m[0].length);
        if(d||w&&w.n<100){ const cola=d?d[0]:String(w.n); raw=String(n)+"."+cola; n=importeLeido(raw); j=d?j+m[0].length+d[0].length:w.fin; }
      }
      const MEDIO=/\s+(?:y\s+medi[oa]|i\s+mig|i\s+mitja|and\s+a\s+half)\b/y;
      if(!mil&&(m=toma(MEDIO,p,j))){ if(n!=null) n+=0.5; medio=true; j+=m[0].length; }
      if(!mil&&(m=toma(/\s*(?:(k|mil|thousand|grand)|(millon(?:es)?|millions?|milio|milions))\b/y,p,j))){
        mil=m[1]?1000:1e6; if(n!=null) n*=mil; medio=false; j+=m[0].length;
        // «3 mil 500», «3 mil quinientos».
        if(m[1]&&m[1]!=="k"){
          const w=toma(/\s+/y,p,j)&&numeroEnPalabras(p,j+toma(/\s+/y,p,j)[0].length);
          if(w&&!w.mil&&w.n>=100&&w.n<1000){ if(n!=null) n+=w.n; comp=true; j=w.fin; }
        }
      }
      if(mil===1000&&!comp&&/(?:mil|thousand)$/.test(p.slice(0,j))&&(m=toma(/\s+(\d{3})(?![\d%a-z]|[.,]\d)/y,p,j))){ if(n!=null) n+=+m[1]; comp=true; j+=m[0].length; }
      if(mil&&!comp&&(m=toma(MEDIO,p,j))){ if(n!=null) n+=mil/2; j+=m[0].length; }
    }
    if(mil===1e6&&(m=toma(/\s+(?:de|d['’]|of)\s*/y,p,j))&&monedaEn(p,j+m[0].length)) j+=m[0].length;
    const mon=ord?null:monedaEn(p,j);
    if(mon){ cur=mon.cur; j=mon.fin;
      // «3 euros con 50», «tres euros con cincuenta céntimos».
      const con=toma(/\s+(?:(con|amb)\s+|(?:y|i|and|with)\s+)?/y,p,j);
      if(con&&Number.isInteger(n)){
        const k=j+con[0].length, d=toma(/\d{1,2}(?![\d.,a-z])/y,p,k), w=d?null:numeroEnPalabras(p,k), v=d?+d[0]:w&&w.n, f=d?k+d[0].length:w&&w.fin;
        if(v>0&&v<100){
          if((m=toma(/\s+(?:centimos?|centims?|cents?)\b/y,p,f))||con[1]&&v>9&&/^\s*(?:$|[,.;)])/.test(p.slice(f))){ n+=v/100; j=f+(m?m[0].length:0); }
          // «100 euros con 50 al mes»: ¿100,50 al mes o 100 y 50 al mes? «3.000 euros con 50 al mes» no tiene duda.
          else if(con[1]&&v>9&&n<1000&&/^\s+(?:al|cada|por|per|a)\s+(?:mes|month)/.test(p.slice(f))){ medio=true; j=f; }
        }
      }
    } else if(!cur&&!mil&&(m=toma(/\s*(?:centimos?|centims?|cents?)\b/y,p,j))){ cur="EUR"; if(n!=null) n/=100; j+=m[0].length; }
    if(pal&&!cur&&!mil&&n<100&&!neg){
      const tras=p.slice(j), previo=p.slice(0,i), una=pal.una;
      if(una==="once"&&/^\s+(?:a|every|each)\s+(?:month|year|week)/.test(tras)) return null;
      const dia=/(?:^|[^a-z])(?:dia|day)\s+$/.test(previo);
      if(ARTICULO.has(una)?!dia&&!(/^\s*(?:ano|any|year|mes|month)\b/.test(tras)&&/(?:^|[^a-z])(?:en|a|durante|durant|in|for|over|within|dentro\s+de)\s+$/.test(previo))
        :!dia&&!TRAS_CHICO.test(tras)&&!ANTE_CHICO.test(previo)&&(/[a-z0-9]/.test(tras)||/[a-z0-9]/.test(previo))) return null;
    }
    if(neg) n=null;
    return {len:j-i, n:n==null?null:Math.round(n*100)/100, raw:raw, cur:cur, mil:!!mil, comp:comp, medio:medio, ord:ord, pal:!!pal,
      junto:/^\d{3}$/.test(raw)&&!mil, escrito:!ord&&/[.,]\d{3}(?:\D|$)|[.,]\d\d$/.test(raw)};
  }
  // → {mask,toks,duda}. `mask` mide lo mismo que `p`; cada cantidad es una marca (TK) que apunta a `toks`.
  function cantidades(p0){
    const toks=[]; let mask="", i=0, duda=false;
    // «5 por ciento» se lee como «5 %»; «por cien euros» y «per cent euros» son cien euros.
    const p=p0.replace(/[\uE000-\uF000]/g," ").replace(/([a-z0-9]+)(\s+)(por\s+cien(?:to)?|per\s+cent|percent)\b(?!\s*(?:euros?|eur|€))/g,function(todo,w,sp,x){
      return /^\d/.test(w)||w in UNIDAD||w in HASTA29||w in DECENA||w==="cien"||w==="cero"||w==="zero"?w+sp+"%"+" ".repeat(x.length-1):todo; });
    while(i<p.length){
      const t=toks.length<2000&&leeCantidad(p,i);
      if(t){ mask+=String.fromCharCode(0xE000+toks.length)+"\uF000".repeat(t.len-1); toks.push(t); i+=t.len; } else mask+=p[i++];
    }
    const de=function(ch){ return toks[ch.charCodeAt(0)-0xE000]; };
    // «3 o 4 mil», «entre 100 y 200», «un par de miles»: no es una cifra. Se quita y se pregunta.
    // Si lo dudoso es el plazo o la cuota («24 o 36 meses»), el total que sí ha dicho se queda.
    const borra=function(m,cola){ if(!cola) duda=true; return " ".repeat(m.length); };
    const COLA="(?:\\s*(?:"+AL_MES+"|(?:"+U_MES+"|"+U_ANO+"|"+U_CUOTA+")\\b))?";
    mask=mask.replace(new RegExp(TK+"(?:-|\\s+(?:o|or|u)\\s+)"+TK+"("+COLA+")","g"),function(m,a,b,cola){ return (esAno(de(a))||esAno(de(b)))&&!de(a).cur&&!de(b).cur?m:borra(m,cola); })
      .replace(new RegExp("(^|[^a-z])((?:de|entre|from|between|des\\s+de)\\s+"+TK+"\\s+(?:a|to|y|and|i|hasta|fins\\s+a)\\s+"+TK+")("+COLA+")","g"),function(m,a,cuerpo,x,y,cola){
        const A=de(x), B=de(y);
        if(!/^(?:entre|between)/.test(cuerpo)&&(/\s(?:y|and|i)\s+[\uE000-\uE7FF]\uF000*$/.test(cuerpo)||!(A.n<B.n)||A.cur&&!B.cur)) return m;
        return a+borra(cuerpo+cola,cola); })
      .replace(new RegExp("(^|[^a-z])((?:(?:un|una|a|unos|unes)\\s+)?(?:par|parell|couple|varios|varias|algunos|cuantos|diversos|few|several)\\s+(?:de\\s+|of\\s+)?(?:"+TK+"|miles|milers|cientos|centenars|thousands?|hundreds?)(?:\\s+(?:de|of|d['’])\\s*)?(?:\\s*(?:€|euros?|eur|dol+ars?|dolares)(?![a-z]))?)","g"),function(m,a,c){ return a+borra(c); })
      .replace(/(^|[^a-z])((?:miles|milers|cientos|centenars|thousands|hundreds)\s+(?:de|of|d['’])\s*(?:euros?|eur|dol+ars?|dolares))\b/g,function(m,a,c){ return a+borra(c); });
    return {mask:mask,toks:toks,de:de,duda:duda};
  }
  // «Coche 2019» o «Japón 2027» son un modelo y una fecha, no dinero; «2.019» y «2019 €» sí.
  const esAno=function(t){ return !t.cur&&!t.escrito&&!t.ord&&Number.isInteger(t.n)&&t.n>=1950&&t.n<=2060; };
  const vacio=function(m){ return " ".repeat(m.length); };
  // Recorre las marcas que casan con `re`; `fn` devuelve false para dejarlas donde están (se quedan en el nombre).
  function quita(ex, re, fn){
    ex.mask=ex.mask.replace(new RegExp("(^|[^a-z0-9])("+re+")","g"),function(todo,a,m){
      const g=[].slice.call(arguments,3,-2).map(function(x){ return typeof x==="string"&&/^[\uE000-\uE7FF]$/.test(x)?ex.de(x):x; });
      return fn.apply(null,g.concat([m,arguments[arguments.length-2]+a.length]))===false?todo:a+vacio(m);
    });
  }
  function abreFrase(texto, s, prefLen, p){
    const c=cantidades(p), ex={orig:String(texto||"").normalize("NFC"),mask:c.mask,de:c.de,duda:c.duda,s:s,datos:{},dos:{},malImporte:false,pref:[]};
    ex.mask.slice(0,prefLen).replace(new RegExp(TK,"g"),function(m,ch){ ex.pref.push(c.de(ch)); return m; });
    ex.mask=" ".repeat(prefLen)+ex.mask.slice(prefLen).replace(/^\s*(?:nuevo|nueva|nou|nova)(?=\s*(?:$|[,;:.\uE000-\uE7FF]|(?:de|del|con|para|amb|per|por)\b))/,vacio);
    return ex;
  }
  // Guarda una cantidad ya leída, en euros. Otra moneda se convierte con el tipo de la app y la tarjeta lo enseña.
  function apunta(ex, campo, t, cero){
    const d=ex.datos; let n=t.n;
    if(t.medio) return;
    if(n==null||!(cero?n>=0:n>0)){ ex.malImporte=true; return; }
    if(t.cur&&t.cur!=="EUR"){
      const e=toEurAmt(n,t.cur,ex.s);
      if(!(e>0)){ d.sinCambio=Object.assign({},d.sinCambio); d.sinCambio[campo]=true; return; }
      d.fx=Object.assign({},d.fx); d.fx[campo]={n:n,cur:t.cur}; n=e;
    }
    if(d[campo]!=null&&d[campo]!==n) ex.dos[campo]=true; else d[campo]=n;
  }
  // Dos importes distintos para lo mismo: ninguno.
  function cierra(ex){
    Object.keys(ex.dos).forEach(function(k){ delete ex.datos[k]; if(ex.datos.fx) delete ex.datos.fx[k]; });
    if(ex.datos.fx&&!Object.keys(ex.datos.fx).length) delete ex.datos.fx;
    const nombre=limpiaNombre(ex.orig,ex.mask);
    if(nombre) ex.datos.name=nombre;
    return ex;
  }
  // «iPhone 16 900 €» o «three fifty a month»: pegados a otro número no se sabe dónde acaba uno y empieza el otro.
  function pegado(ex, t, donde){
    const antes=ex.mask.slice(0,donde), m=new RegExp(TK+"\\s+$").exec(antes);
    if(m){ const a=ex.de(m[1]); return !a.cur&&!a.mil&&!a.escrito&&!a.ord&&a.n!=null&&a.n<1000&&(t.junto||t.pal); }
    const w=t.pal&&/([a-z]+)\s+$/.exec(antes);
    return !!w&&!ARTICULO.has(w[1])&&(w[1] in UNIDAD||w[1] in HASTA29||w[1] in DECENA);
  }
  const APROX="(?:(?:unos|unas|uns|unes|casi|quasi|aprox\\.?|aproximadamente|aproximadament|about|around|almost|nearly|mas\\s+o\\s+menos|mes\\s+o\\s+menys)\\s+)*";
  const RE_CON=new RegExp("(?:^|[^a-z0-9])((?:(por|per|for|at)|de|d\\s*['’]|of|(?:(?:por|per)\\s+)?(?:(?:un|a)\\s+)?(?:valor|importe?|total|amount)(?:\\s+(?:de|of|:))?|worth|(?:(?:que|that)\\s+)?(?:cuestan?|valen?|costa|costs?|val)|(?:(?:le|li|les|els|i)\\s+)?(?:debo|dec|owe)(?:\\s+(?:him|her|them))?|(?:(?:me|em)\\s+)?(?:quedan?|queden))\\s*:?\\s*"+APROX+")$");
  const SIGUE_BIEN=/^\s*(?:$|[,;:.()!?\uE000-\uE7FF]|(?:con|para|a|al|en|de|del|d|por|y|e|que|amb|per|pel|i|with|for|to|in|of|and|from|at|on|desde|des|mas|cuota|quota|pagando|paying|pagant|el|la|the|mi|my|since|over|durante|durant|dia|day|sin|sense|without|by|before|antes|hasta|abans|fins|ya|already|ja|cada|each|every)(?![a-z]))/;
  const SIGUE_COSA=/^\s*(?:%|(?:dias?|dies|days?|noches?|nits?|nights?|semanas?|setmanes|weeks?|personas?|persones|people|plazas?|places|puertas|portes|pulgadas|polzades|inch(?:es)?|gb|tb|gigas|km|cv|cc|metros|metres|m2|kg|kilos?|anos?|anys?|years?|meses|mesos|months?|viajes|hermanos|coches|entradas|tickets)(?![a-z]))/;
  /* Qué cantidad de las que quedan es el importe. Manda la que lleva moneda; si no, la que va tras «de», tras
     una coma o escrita con miles; un número suelto es del nombre. Dos importes posibles, o solo uno dudoso:
     no se guarda nada y se pregunta. `suelto`: acabamos de preguntar el importe y la respuesta es un número. */
  function eligeTotal(ex, campo, suelto){
    const l=ex.pref.map(function(t){ return {t:t,con:true,fuerza:t.cur?3:2,pref:true}; });
    ex.mask.replace(new RegExp(TK,"g"),function(m,ch,donde){
      const t=ex.de(ch), antes=ex.mask.slice(0,donde), tras=ex.mask.slice(donde+m.length), con=RE_CON.exec(antes);
      const o={t:t,desde:con?donde-con[1].length:donde,hasta:donde+m.length,con:!!con,donde:donde};
      const primero=!antes.slice(0,o.desde).trim(), cosa=SIGUE_COSA.test(tras);
      o.sitio=o.con||primero||/[,;:(]\s*$/.test(antes);
      if(t.ord||cosa&&!t.cur) o.fuerza=0;
      else if(t.cur) o.fuerza=3;
      else if(esAno(t)&&!(t.n===2000&&o.con)) o.fuerza=1;
      else if(t.escrito||t.mil&&(t.n!==1000||o.sitio)||t.n>=10000) o.fuerza=2;
      else o.fuerza=o.sitio&&t.n!=null&&(SIGUE_BIEN.test(tras)&&!(con&&con[2]&&t.n<20)||o.con&&primero&&t.n>=100)?2:1;
      l.push(o); return m;
    });
    const de=function(f){ return l.filter(function(o){ return o.fuerza===f; }); }, f3=de(3), f2=de(2), f1=de(1);
    const uno=function(c){ return c.every(function(o){ return o.t.n===c[0].t.n&&o.t.cur===c[0].t.cur; }); };
    let van=[], elegido=null;
    if(suelto&&!f3.length&&f2.length+f1.length===1){ van=f2.concat(f1); elegido=van[0]; }
    else if(f3.length){ van=f3; if(!uno(f3)||f2.length&&!(f3[0].con&&f2.every(function(o){ return !o.sitio&&!o.pref; }))) van=f3.concat(f2.filter(function(o){ return o.sitio; })); else elegido=f3[0]; }
    else if(f2.length){ van=f2; if(uno(f2)) elegido=f2[0]; }
    else if(f1.some(function(o){ return o.t.n==null; })){ ex.malImporte=true; return null; }
    if(elegido&&!elegido.pref&&!elegido.con&&pegado(ex,elegido.t,elegido.donde)) elegido=null;
    if(elegido&&ex.duda&&!suelto) elegido=null;
    van.forEach(function(o){ if(!o.pref) ex.mask=ex.mask.slice(0,o.desde)+" ".repeat(o.hasta-o.desde)+ex.mask.slice(o.hasta); });
    if(elegido) apunta(ex,campo,elegido.t);
    return elegido;
  }
  const PAGA="(?:(?:al|cada)\\s+mes\\s+)?(?:(?:una?|a)\\s+)?(?:cuotas?|quotes|quotas?|pagando|paying|pagant|pago|pagare?|pay|letras?|mensualidad(?:es)?|mensualitats?|(?:monthly\\s+)?(?:payments?|instal+ments?)|a\\s+razon)(?:\\s+(?:mensual(?:e?s)?|al\\s+mes))?(?:\\s+(?:de|of|d['’]))?\\s*:?\\s*"+APROX;
  function leeCuotaMes(ex){
    const pon=function(t,todo,donde){
      if(pegado(ex,t,donde+todo.search(/[\uE000-\uE7FF]/))){ ex.dos.monthly=true; return; }
      ex.compuesta=t.comp; apunta(ex,"monthly",t);
    };
    // «1.200 al año» o «50 a la semana» no es una cuota al mes: ni se guarda ni se toma por el total.
    quita(ex,"(?:"+PAGA+")?"+TK+"\\s*"+OTRO_RITMO,function(t){ return t.ord?false:undefined; });
    quita(ex,"(?:"+PAGA+"|(?:y|and|i|a|at)\\s+"+APROX+"|"+APROX+")"+TK+"\\s*"+AL_MES,pon);
    quita(ex,PAGA+TK+"(?!\\s*(?:"+U_MES+"|"+U_CUOTA+"))",function(t,todo,donde){ if(esAno(t)) return false; pon(t,todo,donde); });
  }
  function extraeDeuda(texto, s, prefLen, suelto){
    const ex=abreFrase(texto,s,prefLen,plano1a1(String(texto||"").normalize("NFC"))), d=ex.datos;
    const entero=function(t,max){ return !t.cur&&!t.mil&&Number.isInteger(t.n)&&t.n>=1&&t.n<=max; };
    const alPlazo=function(n){ if(d.months!=null&&d.months!==n) ex.dos.months=true; else d.months=n; };
    // 1. Interés: «al 5 %», «5 % TAE», «interés del 5», «sin intereses».
    const INTERES="(?:interes(?:os|es|sos)?|interest(?:\\s+rate)?|tae|tin|apr)";
    const ponApr=function(t){
      if(t.cur) return false;
      const v=t.raw?planEditNumber(t.raw.replace(/\s/g,""),true):t.n;
      if(v!=null&&v>=0&&v<=100&&d.apr==null) d.apr=v;
    };
    quita(ex,"(?:(?:(?:con|amb|with|al|a|at)\\s+)?(?:(?:un|una?|el|l['’])\\s*)?"+INTERES+"\\s*(?:del?|al?|of|at|:)?\\s*(?:un\\s+|l['’]\\s*)?|(?:(?:con|amb|with|al|a|at|del?)\\s+)?(?:(?:un|an?)\\s+)?)"+TK+"\\s*%(?:\\s*(?:de\\s+|d['’]\\s*)?"+INTERES+"(?![a-z]))?(?:\\s*(?:anual|al\\s+ano|a\\s+year|per\\s+year|yearly))?",ponApr);
    quita(ex,"(?:(?:con|amb|with|al|a|at)\\s+)?(?:(?:un|an?)\\s+)?"+INTERES+"\\s+(?:del?|al?|of|at)?\\s*"+TK+"(?!\\s*(?:"+AL_MES+"|"+U_MES+"|"+U_ANO+"|"+U_CUOTA+"))",ponApr);
    quita(ex,"(?:sin|sense|without|no|zero)\\s+"+INTERES+"(?![a-z])|interest[\\s-]+free",function(){ if(d.apr==null) d.apr=0; });
    // 2. Día de cobro: «el día 5», «el 5 de cada mes», «on the 5th».
    const ponDia=function(t){ if(!entero(t,31)) return false; if(d.day==null) d.day=t.n; };
    const DEL_MES="\\s+(?:de\\s+cada|del|de|of\\s+each|of\\s+every|of\\s+the|each|every|cada)\\s+(?:mes|month)\\b";
    quita(ex,"(?:(?:el|els|on|the|cada|each|every|los|todos)\\s+)*(?:dias?|day)\\s+"+TK+"(?!\\s*(?:%|"+U_MES+"\\b|"+U_ANO+"\\b))(?:"+DEL_MES+")?",ponDia);
    quita(ex,"(?:(?:el|els|on|the|cada|each|every)\\s+)+"+TK+DEL_MES,ponDia);
    quita(ex,"(?:(?:on|the|every|each)\\s+)*"+TK+"("+DEL_MES+")?",function(t,delMes,m){ if(!t.ord||!delMes&&!/^(?:on|the|every|each)\s/.test(m)) return false; return ponDia(t); });
    // 3. «12 cuotas de 100 €» dice cuántas y de cuánto: el total es 12 × 100, no 100 (29/12/2026).
    let cuotas=null;
    quita(ex,"(?:(?:en|a|de|in|amb|con|with)\\s+)?"+TK+"\\s*(?:(?:monthly|equal)\\s+)?(?:("+U_CUOTA+")|"+U_MES+")(?:\\s+(?:mensual(?:e?s)?|iguales|iguals))?\\s+(?:(de|of|d['’])\\s*|(a|at|por|per|x|pagando|paying|pagant)\\s+)?(?:(?:una?\\s+)?(?:cuota|quota)\\s+de\\s+)?"+APROX+TK+"(\\s*"+AL_MES+")?(?!\\s*(?:"+U_MES+"|"+U_ANO+"|"+U_CUOTA+")(?![a-z]))",function(n,cuota,de,a,x,alMes){
      if(!entero(n,600)) return false;
      alPlazo(n.n);
      if(alMes||(cuota?de||a:a)) apunta(ex,"monthly",x);
      // «24 meses de 100 €» y «12 cuotas 1.200 €» pueden ser la cuota o el total: se pregunta.
      else { ex.duda=true; return; }
      if(cuota) cuotas=n.n;
    });
    // 4. Plazo: «a 24 meses», «en 2 años y medio», «2 años y 6 meses».
    let durante=false;
    const Y="\\s+(?:y|i|and)\\s+", EN="(?:(en|a|de|durante|durant|for|over|per|in|por|amb|con|with)\\s+)?";
    const enPlazo=function(c,n,tal){ if(/^(?:durante|durant|for|per|por)$/.test(c||"")) durante=true; if(n>=1&&n<=600&&Number.isInteger(n)) alPlazo(n); };
    quita(ex,EN+TK+"\\s*"+U_ANO+Y+TK+"\\s*"+U_MES+"\\b",function(c,a,m){ if(!entero(a,50)||!entero(m,600)) return false; enPlazo(c,a.n*12+m.n); });
    quita(ex,EN+TK+"\\s*"+U_ANO+"\\b("+Y+"(?:medio|mig|a\\s+half)\\b)?",function(c,t,medio){ if(t.cur||t.mil||t.n==null||!Number.isInteger(t.n*12)) return false; enPlazo(c,t.n*12+(medio?6:0)); });
    quita(ex,EN+TK+"\\s*(?:("+U_CUOTA+")|(mes|month)|"+U_MES+")\\b",function(c,t,cu,uno){ if(!entero(t,600)||uno&&t.n!==1) return false; enPlazo(c,t.n); });
    quita(ex,"(for|over|in)\\s+a\\s+year\\b",function(c){ enPlazo(c,12); });
    // 5. Cuota al mes y, con lo que queda, el total.
    leeCuotaMes(ex);
    const tot=eligeTotal(ex,"value",suelto);
    // «100 € durante 12 meses» sin nada más: ¿el total o lo que paga cada mes?
    if(tot&&durante&&!tot.con&&!suelto&&d.monthly==null) ex.dos.value=true;
    // Dictado sin pausas, «tres mil cien al mes» puede ser 3.100 al mes o 3.000 y 100 al mes.
    if(!suelto&&ex.compuesta&&d.value==null) ex.dos.monthly=true;
    if(cuotas&&d.monthly>0&&!ex.dos.monthly&&!ex.dos.months){
      const suma=Math.round(cuotas*d.monthly*100)/100;
      if(d.value==null){ if(!ex.duda&&!tot&&!(d.apr>0)&&!(d.sinCambio&&d.sinCambio.value)){ d.value=suma; d.porCuotas=true; } }
      else if(d.value>suma+0.005*cuotas) ex.dos.value=true;
    }
    return cierra(ex);
  }
  function extraeMeta(texto, s, ahora, prefLen, suelto){
    // 1. Fecha objetivo (mes futuro, YYYY-MM o MM/YYYY), antes de leer cantidades: sus cifras no son dinero.
    let p=plano1a1(String(texto||"").normalize("NFC")), fecha="";
    const cola=function(re,fn){ p=p.slice(0,prefLen)+p.slice(prefLen).replace(re,fn); };
    cola(/\b(20\d\d)[\/-](0?[1-9]|1[0-2])\b/g,function(m,y,mo){ if(!fecha) fecha=y+"-"+String(+mo).padStart(2,"0"); return vacio(m); });
    cola(/\b(0?[1-9]|1[0-2])[\/-](20\d\d)\b/g,function(m,mo,y){ if(!fecha) fecha=y+"-"+String(+mo).padStart(2,"0"); return vacio(m); });
    cola(new RegExp("(?:\\b(?:en|para|antes\\s+de|hasta|by|before|until|in|for|al|pel|per\\s+al|per\\s+a|per|abans\\s+de|fins\\s+al?)\\s+)?(?:\\b(?:el|the|by|before|on|until|del?)\\s+\\d{1,2}\\s+|\\b(?:(?:el|the)\\s+)?\\d{1,2}(?:\\s+(?:de\\s+|d\\s*['’]\\s*|of\\s+)|(?:st|nd|rd|th)\\s+(?:of\\s+)?))?\\b("+MES_LARGO_RE+"|may)\\b(?:\\s+\\d{1,2}(?:st|nd|rd|th)\\b)?(?:,?\\s+(?:(?:de|del|of)\\s+)?(20[2-9]\\d)\\b(?!\\s*(?:€|eur|\\$|£|mil\\b|k\\b|dol|pound|lib|lliu)))?","g"),function(m,mn,y){
      if(!fecha&&MES_DE[mn]) fecha=mesFuturo(MES_DE[mn],y,ahora);
      return vacio(m);
    });
    const ex=abreFrase(texto,s,prefLen,p), d=ex.datos;
    // «en 6 meses» es una fecha; «viaje de 2 semanas» es del nombre.
    quita(ex,"(?:en|in|dentro\\s+de|within|d\\s*['’]\\s*aqui\\s+a?)\\s*"+TK+"\\s*(?:("+U_MES+")|"+U_ANO+")\\b",function(t,mes){
      const n=t.n*(mes?1:12);
      if(t.cur||t.mil||!Number.isInteger(n)||n<1||n>600) return false;
      if(!fecha){ const h=new Date(ahora), k=h.getFullYear()*12+h.getMonth()+n; fecha=Math.floor(k/12)+"-"+String(k%12+1).padStart(2,"0"); }
    });
    if(fecha) d.deadline=fecha;
    // 2. Aportación mensual y 3. ya ahorrado, si lo dice.
    leeCuotaMes(ex);
    if(d.monthly!=null) quita(ex,"(?:durante|durant|for|over)\\s+"+TK+"\\s*"+U_MES+"(?![a-z])",function(){});
    const YA="(?:ahorrad[oa]s?|guardad[oa]s?|saved|estalviats?|estalviad(?:a|es)|guardats?|already)\\b";
    const ponYa=function(t){ if(esAno(t)) return false; apunta(ex,"saved",t,true); };
    quita(ex,"(?:(?:de\\s+los\\s+que|y|and|i|e|with|con|amb)\\s+)?(?:(?:ya|ja|i|i\\s+already|he|already)\\s+)*(?:tengo|llevo|"+YA+"|have(?:\\s+already)?(?:\\s+saved)?|tinc|porto)\\s+(?:(?:ya|ja|already|"+YA+")\\s+)*"+APROX+TK+"(?:\\s+(?:ya\\s+|ja\\s+|already\\s+)?"+YA+")?",ponYa);
    quita(ex,"(?:(?:y|and|i|with|con|amb)\\s+)?"+TK+"\\s+(?:ya\\s+|ja\\s+|already\\s+)?"+YA,ponYa);
    // 4. Objetivo total.
    eligeTotal(ex,"target",suelto);
    if(!suelto&&ex.compuesta&&d.target==null) ex.dos.monthly=true;
    return cierra(ex);
  }

  // Los importes dados en otra moneda, con el tipo de AHORA: si cambia con la tarjeta abierta, `vigente` la descarta.
  function alCambio(s, datos){
    const d=Object.assign({},datos), avisos=[];
    Object.keys(datos.fx||{}).forEach(function(k){
      const o=datos.fx[k]; d[k]=toEurAmt(o.n,o.cur,s);
      avisos.push(punto("as_p_cambio",{s:NF.format(o.n)+" "+(CUR_SYM[o.cur]||o.cur)+" = "+(d[k]==null?"—":eur(d[k]))}));
    });
    if(datos.porCuotas&&d.monthly>0) d.value=Math.round(d.months*d.monthly*100)/100;
    return {datos:d,avisos:avisos};
  }

  function proponeDeuda(s, dichos){
    const cambio=alCambio(s,dichos), datos=cambio.datos;
    const account=datos.account&&((s.accounts||[]).some(function(a){ return a&&a.ent===datos.account; })||datos.account==="familia")?datos.account:deudaCuentaHabitual(s);
    const form={name:datos.name,value:datos.value,monthly:datos.monthly||"",months:datos.months||"",day:datos.day||"",
      account:account,down:"",balloon:"",paid:"",apr:datos.apr!=null?datos.apr:"",restarPres:false};
    const r=deudaNueva(form);
    if(r.error) return dice(r.error);
    const d=r.debt;
    // Comprueba si ya existe una deuda idéntica (evita duplicar si llegó del otro móvil con la tarjeta abierta).
    const dup=(s.debts||[]).some(function(x){ return x&&!x.archivedAt&&normal(x.name)===normal(d.name)&&Math.round((Number(x.value)||0)*100)===Math.round(d.value*100)&&Math.round((Number(x.monthly)||0)*100)===Math.round(d.monthly*100); });
    if(dup) return null;
    const puntos=[punto("as_p_deuda",d.name),punto("as_p_importe",eur(d.value))];
    if(datos.monthly>0) puntos.push(punto("as_p_cuota",eur(d.monthly)));
    if(datos.months>0){
      puntos.push(punto("as_p_plazo",txt("as_meses_n",{n:d.months})));
      if(!(datos.monthly>0)) puntos.push(punto("as_p_cuota",eur(d.monthly)));
    }
    if(datos.day>0) puntos.push(punto("as_p_dia",txt("as_dia_n",{n:d.day})));
    if(datos.apr!=null) puntos.push(punto("as_p_interes",debtEditNum(d.apr)+" %"));
    cambio.avisos.forEach(function(a){ puntos.push(a); });
    // El mismo aviso que la hoja de Deudas: con el día ya pasado, la deuda nace con una cuota menos (29/12/2026).
    if(datos.day>0&&datos.months>0&&debtPaidCount(d)>0) puntos.push(punto("as_p_ojo",txt("db_this_month")));
    puntos.push(punto("as_p_cuenta",entOf(d.account).label));
    return propone("crearDeuda",{datos:dichos,form:form},puntos);
  }
  function proponeMeta(s, dichos){
    const cambio=alCambio(s,dichos), datos=cambio.datos;
    const form={name:datos.name,emoji:"🎯",target:datos.target,saved:datos.saved||0,deadline:datos.deadline||"",monthly:datos.monthly||0};
    if(!(form.target>0)) return dice("as_mal_importe");
    const dup=(s.goals||[]).some(function(x){ return x&&normal(x.name)===normal(form.name)&&Math.round((Number(x.target)||0)*100)===Math.round(form.target*100); });
    if(dup) return null;
    const puntos=[punto("as_p_meta",form.name),punto("as_p_objetivo",eur(form.target))];
    if(form.deadline){
      const y=form.deadline.slice(0,4), m=+form.deadline.slice(5,7);
      puntos.push(punto("as_p_fecha",cap1(monthLong(m-1))+" "+y));
    }
    if(form.monthly>0) puntos.push(punto("as_p_al_mes",eur(form.monthly)));
    if(form.saved>0) puntos.push(punto("as_p_ahorrado",eur(form.saved)));
    cambio.avisos.forEach(function(a){ puntos.push(a); });
    return propone("crearMeta",{datos:dichos,form:form},puntos);
  }
  // Sin el cambio de esa moneda no hay cifra en euros: se pide en euros, no se guarda el mismo número.
  const pideImporte=function(datos,campo,k){ return datos.sinCambio&&datos.sinCambio[campo]?txt("as_sin_cambio"):txt(k,{nombre:datos.name}); };
  function siguienteDeuda(s, datos){
    if(!datos.name) return {frase:txt("as_cd_nombre"),borrador:{tipo:"deuda",paso:"nombre",datos:datos}};
    if(!(datos.value>0)) return {frase:pideImporte(datos,"value","as_cd_importe"),borrador:{tipo:"deuda",paso:"importe",datos:datos}};
    if(!(datos.monthly>0)&&!(datos.months>0)) return {frase:pideImporte(datos,"monthly","as_cd_cuota"),borrador:{tipo:"deuda",paso:"cuota",datos:datos}};
    const p=proponeDeuda(s,datos);
    return p||dice("as_ha_cambiado");
  }
  function siguienteMeta(s, datos){
    if(datos.sinCambio&&(datos.sinCambio.monthly||datos.sinCambio.saved)) return dice("as_sin_cambio");
    if(!datos.name) return {frase:txt("as_cm_nombre"),borrador:{tipo:"meta",paso:"nombre",datos:datos}};
    if(!(datos.target>0)) return {frase:pideImporte(datos,"target","as_cm_objetivo"),borrador:{tipo:"meta",paso:"objetivo",datos:datos}};
    const p=proponeMeta(s,datos);
    return p||dice("as_ha_cambiado");
  }
  // Suma al borrador lo que falte de una respuesta, con su cambio de moneda.
  function junta(datos, ex, campos){
    campos.forEach(function(k){
      if(ex[k]==null||ex[k]===""||datos[k]!=null) return;
      datos[k]=ex[k];
      if(ex.fx&&ex.fx[k]){ datos.fx=Object.assign({},datos.fx); datos.fx[k]=ex.fx[k]; }
      if(k==="value"&&ex.porCuotas) datos.porCuotas=true;
    });
    if(ex.sinCambio) datos.sinCambio=ex.sinCambio;
    return datos;
  }
  const DE_DEUDA=["value","monthly","months","day","apr"], DE_META=["target","deadline","monthly","saved"];
  function sigueBorrador(texto, s, ahora, b){
    if(CANCELAR_RE.test(normal(texto))) return {frase:txt("as_cancelado"),cancelar:true};
    const deuda=b.tipo==="deuda", datos=Object.assign({},b.datos), campos=deuda?DE_DEUDA:DE_META, total=campos[0];
    const otra=function(k,d){ return {frase:txt(k),borrador:d?Object.assign({},b,{datos:d}):b}; };
    const sigue=function(d){ return deuda?siguienteDeuda(s,d):siguienteMeta(s,d); };
    const ex=deuda?extraeDeuda(texto,s,0,b.paso!=="nombre"):extraeMeta(texto,s,ahora,0,b.paso!=="nombre"), e=ex.datos;
    delete datos.sinCambio;
    if(b.paso==="nombre"){
      if(ex.malImporte) return otra("as_mal_importe");
      if(e.name) datos.name=e.name;
      junta(datos,e,campos);
      return datos.name?sigue(datos):otra("as_mal_nombre",datos);
    }
    if(b.paso==="importe"||b.paso==="objetivo"){
      if(ex.malImporte) return otra("as_mal_importe");
      if(e.sinCambio&&e.sinCambio[total]) return otra("as_sin_cambio");
      if(!(e[total]>0)) return otra("as_mal_importe");
      // «Coche 8000» → «¿Cuánto debes?» → «8000»: ese número era el importe, no parte del nombre.
      const cola=/^(.*\S)\s+(\d[\d.,]*)$/.exec(datos.name||"");
      if(cola&&e[total]>=100&&!(e[total]>=1950&&e[total]<=2060)&&importeLeido(cola[2])===e[total]) datos.name=cola[1];
      return sigue(junta(datos,e,campos));
    }
    if(deuda&&b.paso==="cuota"){
      if(ex.malImporte) return otra("as_mal_cuota");
      if(e.sinCambio) return otra("as_sin_cambio");
      // Un número suelto en este paso es la cuota al mes («100», «100 €»); «24» o «en 24» puede ser el plazo.
      if(e.value>0&&!e.porCuotas&&!(e.monthly>0)&&!(e.months>0&&e.value===datos.value)){
        if(/^\s*(?:(?:en|a|in|over)\s+\d+|12|18|24|30|36|48|60|72|84)\s*$/.test(plano1a1(texto))) return otra("as_mal_cuota");
        e.monthly=e.value; if(e.fx&&e.fx.value) e.fx={monthly:e.fx.value};
      }
      delete e.value; delete e.porCuotas;
      junta(datos,e,campos);
      return datos.monthly>0||datos.months>0?sigue(datos):otra("as_mal_cuota");
    }
    return {frase:txt("as_cancelado"),cancelar:true};
  }
  function intentaCrear(texto, q, s, ahora){
    if(PREGUNTA_REAL.test(q)||BORRAR.test(q)) return null;
    const p=cantidades(plano1a1(texto)).mask;
    const mDeuda=RE_ALTA_DEUDA.exec(p), mMeta=!mDeuda&&(RE_ALTA_META.exec(p)||RE_AHORRAR.exec(p));
    if(!mDeuda&&!mMeta){
      // Negación directa de crear deuda o meta («no añadas una deuda», «don't add a debt»).
      if(RE_NEG_ALTA.test(q)&&(RE_ALTA_DEUDA.test(p.replace(/^\s*(?:no|not|don'?t|do not|never|nunca|mai)\s+/,""))||RE_ALTA_META.test(p.replace(/^\s*(?:no|not|don'?t|do not|never|nunca|mai)\s+/,""))||RE_AHORRAR.test(p.replace(/^\s*(?:no|not|don'?t|do not|never|nunca|mai)\s+/,"")))) return dice("as_negacion");
      return null;
    }
    if(RE_NEG_ALTA.test(q.replace(/\bno interest\b/g,""))) return dice("as_negacion");
    if(mDeuda){
      const ex=extraeDeuda(texto,s,mDeuda[0].length);
      if(ex.malImporte) return dice("as_mal_importe");
      return siguienteDeuda(s,ex.datos);
    }
    const ex=extraeMeta(texto,s,ahora,mMeta[0].length);
    if(ex.malImporte) return dice("as_mal_importe");
    return siguienteMeta(s,ex.datos);
  }

  /* → null (no es una orden: que conteste la ayuda) | {frase} | {frase,borrador} | {frase,cancelar} |
       {frase,filas,total} | {frase,opciones:[{etiqueta,respuesta}]} | {propuesta}. Solo lee: nunca cambia `estado`. */
  function interpreta(texto, estado, ahora, borrador){
    ahora=ahora==null?Date.now():Number(ahora);
    if(!estado||!String(texto||"").trim()||String(texto).length>300) return null;
    if(borrador) return sigueBorrador(texto,estado,ahora,borrador);
    const f=lee(texto,ahora), q=normal(texto);
    const falta=faltaSaldo(q,f,estado); if(falta) return falta;
    if(POR_QUE.test(q)) return CONTAR.test(q)?porQue(estado,f,ahora):null;
    const b=BUSCAR.exec(q); if(b) return f.mala?dice("as_no_fecha"):buscar(estado,f,ahora,b[1]);
    const alta=intentaCrear(texto,q,estado,ahora); if(alta) return alta;
    if(PREGUNTA_AYUDA.test(q)) return null;
    const c=CREAR.exec(q); if(c) return Object.assign(dice("as_crear"),{abrir:"recibo"});
    return orden(estado,f,ahora);
  }
  /* Antes de escribir: la MISMA propuesta calculada sobre el estado vivo, o null si algo de lo que
     enseñaba la tarjeta ha cambiado mientras estaba abierta. */
  function vigente(p, estado, ahora){
    ahora=ahora==null?Date.now():Number(ahora);
    const a=p&&p.args, s=estado;
    if(!a||!s) return null;
    if(p.herramienta==="crearDeuda"){
      const r=proponeDeuda(s,a.datos);
      return r&&r.propuesta&&JSON.stringify(r.propuesta)===JSON.stringify(p)?r.propuesta:null;
    }
    if(p.herramienta==="crearMeta"){
      const r=proponeMeta(s,a.datos);
      return r&&r.propuesta&&JSON.stringify(r.propuesta)===JSON.stringify(p)?r.propuesta:null;
    }
    const por=function(l,id){ return (l||[]).find(function(o){ return o&&o.id===id; }); }, x=por(s.expenses,a.expenseId);
    if(!x||x.possibleDup||expenseIsTombstoned(x,expenseDeletedSet(s))) return null;
    let r=null;
    if(p.herramienta==="enlazar"){ const f=por(s.fixed,a.fixedId); r=f&&enlazar(s,x,f,ahora); }
    else if(p.herramienta==="recategorizar") r=recategorizar(s,x,a.cat);
    else if(p.herramienta==="cuota"){ const d=por(s.debts,a.debtId); r=d&&cuota(s,x,d); }
    else if(p.herramienta==="traspaso") r=traspaso(s,x,a.modo==="efectivo");
    return r&&r.propuesta&&JSON.stringify(r.propuesta)===JSON.stringify(p)?r.propuesta:null;
  }
  // `MC_ASIST` lo declara el bundle (`var`); si aún no está, se crea para no depender del orden.
  globalThis.MC_ASIST=globalThis.MC_ASIST||{};
  globalThis.MC_ASIST.api={interpreta:interpreta,vigente:vigente,aplicaEnlace:aplicaEnlace};
})();
/* EJECUTOR DEL ASISTENTE DE ÓRDENES (#938, fase 1). Va detrás del intérprete en public/asistente.js.
   Solo conoce las herramientas de HERRAMIENTAS y ninguna escribe sin el «Sí» de la tarjeta. Entre que
   se pinta la tarjeta y se pulsa puede llegar el banco o el otro móvil: `vigente` se repite sobre el
   estado que de verdad se va a cambiar, y si algo de lo enseñado es ya distinto no se toca nada. */
(function(){
  const A=globalThis.MC_ASIST, ESPERA_MS=16, VUELTAS=120;
  const di=function(x){ return x.s!=null?x.s:x.v?tf(x.k,x.v):t(x.k); };
  // La misma forma que pinta «Pregúntame». `low:false`: una orden nunca ofrece la ayuda en línea.
  const responder=function(ui,frase,mas){ ui.pinta(Object.assign({phrase:di(frase),action:null,topicIds:[],stepsId:null,low:false},mas)); };
  const di1=function(ui,k,mas){ responder(ui,{k:k},mas); };
  const por=function(l,id){ return (l||[]).find(function(o){ return o&&o.id===id; }); };
  const espera=function(listo){
    return new Promise(function(ok){ let n=0; (function mira(){ if(listo()||++n>VUELTAS) ok(); else setTimeout(mira,ESPERA_MS); })(); });
  };
  /* `paso(estadoVivo)` → {state,subir} o null. React puede ejecutar el updater después de volver de
     `set`, así que lo que sube a la nube sale de lo que se escribió, no de un cálculo aparte. */
  function escribe(paso, sube){
    let r, tarde=false;
    A.set(function(s){
      if(tarde) return s;
      try{ r=paso(s)||null; }catch(e){ r=null; }
      return r?r.state:s;
    });
    return espera(function(){ return r!==undefined; }).then(function(){
      if(r===undefined) tarde=true;   // se contesta «no he tocado nada»: que no escriba luego
      if(r&&sube&&cloud.enabled()) (r.subir||[]).forEach(function(e){ cloud[sube](e).catch(function(){}); });
      return r||null;
    });
  }

  /* ---------- Herramientas: hace(propuesta, sigue) → promesa de null (no se tocó nada) o {deshacer?} ---------- */
  function enlazar(p, sigue){
    const a=p.args, dueno=A.st.current._historyOwner;
    return escribe(function(s){ return sigue(s)?A.api.aplicaEnlace(s,a):null; },"setExpenseRecibo").then(function(r){
      // Cambiar de un recibo a otro, o quitarle el sitio a otro cargo, no tiene Deshacer en la app: aquí tampoco.
      return r&&{deshacer:a.modo==="cambiar"||a.cede?null:function(){
        return escribe(function(s){ return s._historyOwner===dueno?desenlaza(s,a):null; },"setExpenseRecibo");
      }};
    });
  }
  // Los Deshacer de «Sí, es este» y «Ya llegó» (ficha del recibo): solo si el enlace sigue como se dejó.
  function desenlaza(s, a){
    let base=s;
    if(a.modo==="enlazar"){
      const f=por(s.fixed,a.fixedId), q=f&&f.paymentProofs&&f.paymentProofs[a.y*12+a.m];
      if(!(q&&q.kind==="expense"&&q.expenseId===a.expenseId)) return null;
      base=linkFixedPayment(s,a.expenseId,null,a.y,a.m,a.today);
    }
    const d=desmarcarCargoEnlazado(base,a.expenseId,a.fixedId,s);
    return d?{state:d.state,subir:[d.e]}:base===s?null:{state:base,subir:[]};
  }
  function cuota(p, sigue){
    return escribe(function(s){
      const r=sigue(s)?marcarCuotaAMano(s,p.args.expenseId,p.args.debtId):null;
      return r&&{state:r.state,subir:[r.e]};
    },"setExpenseDeuda").then(function(r){ return r&&{}; });
  }
  /* `setCat` trae su propio `set`, así que aquí no se puede mirar dentro. Se mira justo antes y solo
     se sigue si React contestó en el acto y con el estado ya pintado: sin cambios en cola, lo
     comprobado es exactamente lo que `setCat` va a cambiar. Si no, se reintenta. */
  function recategorizar(p, sigue){
    const id=p.args.expenseId, cat=p.args.cat;
    return new Promise(function(ok){
      let n=0;
      (function prueba(){
        let visto, vale=false;
        A.set(function(s){ visto=s; vale=sigue(s); return s; });
        if(visto&&visto===A.st.current){
          if(!vale||!A.setCat){ ok(null); return; }
          A.setCat(por(visto.expenses,id),cat);
          // Este mira justo lo que dejó `setCat`: mirando la pantalla, un cambio posterior a la misma fila
          // hacía contestar «no he tocado nada» con la categoría ya escrita y subida.
          let hecho;
          A.set(function(s){ if(hecho===undefined) hecho=(por(s.expenses,id)||{}).category===cat; return s; });
          espera(function(){ return hecho!==undefined; }).then(function(){ ok(hecho?{}:null); });
        } else if(++n>VUELTAS) ok(null); else setTimeout(prueba,ESPERA_MS);
      })();
    });
  }
  // Con `tarjetaPropia` pregunta la app y escribe ella tras su «Sí»: aquí solo se abre.
  function traspaso(p){
    const x=por(A.st.current.expenses,p.args.expenseId);
    if(p.args.modo==="propio") A.traspaso(x);
    // Sin esta condición `setCat` pasaría la fila a traspaso sin preguntar.
    else if(canRecognizeWithdrawal(x,A.st.current)&&canRecognizeWithdrawal(x)) A.setCat(x,"traspaso");
    else return false;
    return true;
  }
  function crearDeuda(p, sigue){
    const id=uid(), dueno=A.st.current._historyOwner;
    let creada=null;
    return escribe(function(s){
      if(!sigue(s)) return null;
      const r=deudaNueva(Object.assign({},p.args.form,{id:id}));
      if(r.error) return null;
      const ns=deudaCrear(s,r.debt);
      if(ns===s) return null;
      creada=r.debt;
      return {state:ns};
    }).then(function(r){
      return r&&creada&&{
        abrir:"debts",
        deshacer:function(){
          return escribe(function(s){
            if(s._historyOwner!==dueno) return null;
            const cur=por(s.debts,id);
            if(!cur||JSON.stringify(cur)!==JSON.stringify(creada)) return null;
            const ns=planSyncDeleteDebt(s,id);
            return ns!==s?{state:ns}:null;
          });
        }
      };
    });
  }
  function crearMeta(p, sigue){
    const id=uid(), dueno=A.st.current._historyOwner;
    let creada=null;
    return escribe(function(s){
      if(!sigue(s)) return null;
      const g=metaNueva(Object.assign({},p.args.form,{id:id}));
      const ns=metaCrear(s,g);
      if(ns===s) return null;
      creada=g;
      return {state:ns};
    }).then(function(r){
      return r&&creada&&{
        abrir:"goals",
        deshacer:function(){
          return escribe(function(s){
            if(s._historyOwner!==dueno) return null;
            const cur=por(s.goals,id);
            if(!cur||metaTieneAportes(s,id)||JSON.stringify(cur)!==JSON.stringify(creada)) return null;
            const ns=goalSyncQuita(s,id);
            return ns!==s?{state:ns}:null;
          });
        }
      };
    });
  }
  const HERRAMIENTAS={enlazar:enlazar, cuota:cuota, recategorizar:recategorizar, traspaso:traspaso, crearDeuda:crearDeuda, crearMeta:crearMeta};
  let borrador=null, borradorDueno=null;

  function propon(p, ui){
    const n=p.herramienta, dueno=A.st.current._historyOwner;
    if(!Object.prototype.hasOwnProperty.call(HERRAMIENTAS,n)||(n==="recategorizar"||n==="traspaso")&&!(A.setCat&&A.traspaso)) return di1(ui,"as_fuera");
    const sigue=function(s){ return s._historyOwner===dueno&&!!A.api.vigente(p,s); };
    // Una opción puede pulsarse mucho después de pintarse.
    if(!sigue(A.st.current)) return di1(ui,"as_ha_cambiado");
    if(p.tarjetaPropia) return di1(ui,traspaso(p)?"as_tarjeta":"as_ha_cambiado");
    let hecho=false;
    askConfirm({title:t("as_hago"),points:p.puntos.map(function(q){ return q.map(di); }),ok:t("help_consent_yes"),cancel:t("f_no")}).then(function(si){
      if(hecho) return;
      hecho=true;
      if(si!==true){ di1(ui,"as_negacion"); return; }
      return HERRAMIENTAS[n](p,sigue).then(function(r){
        if(!r) di1(ui,"as_ha_cambiado");
        else{
          const mas={};
          if(r.abrir) mas.action=r.abrir;
          if(r.deshacer) mas.extra=botonDeshacer(r.deshacer,ui);
          di1(ui,"as_hecho",mas);
        }
      });
    });
  }
  function botonDeshacer(deshacer, ui){
    let ya=false;
    return React.createElement("button",{type:"button",className:"btn btn-ghost aely-help-cta","data-testid":"asist-deshacer",onClick:function(){
      if(ya) return; ya=true;
      deshacer().then(function(r){ di1(ui,r?"as_deshecho":"as_ha_cambiado"); });
    }},t("f_undo"));
  }
  function botonCancelar(ui){
    return React.createElement("button",{type:"button",className:"btn btn-ghost aely-help-cta","data-testid":"asist-cancelar",onClick:function(){
      borrador=null; borradorDueno=null;
      di1(ui,"as_cancelado");
    }},t("fj_cancel"));
  }
  function trata(r, ui, dueno){
    if(r.borrador){ borrador=r.borrador; borradorDueno=dueno; }
    else{ borrador=null; borradorDueno=null; }
    if(r.propuesta){ propon(r.propuesta,ui); return; }
    const mas={};
    // El alta de recibos es un formulario de su pantalla: se ofrece el botón que lleva allí.
    if(r.abrir) mas.action=r.abrir==="meta"?"goals":"receipts";
    if(r.borrador) mas.extra=botonCancelar(ui);
    if(r.opciones) mas.extra=React.createElement("div",{className:"aely-help-topics","data-testid":"asist-opciones"},r.opciones.map(function(o,i){
      return React.createElement("button",{key:i,type:"button",className:"rchip aely-help-topic",onClick:function(){ trata(o.respuesta,ui,dueno); }},o.etiqueta);
    }));
    if(r.filas) mas.extra=React.createElement("ul",{className:"hint aely-help-steps","data-testid":"asist-filas"},r.filas.map(function(x){
      return React.createElement("li",{key:x.id},(x.entra?"+":"")+x.texto);
    }));
    responder(ui,r.frase,mas);
  }
  A.api.limpia=function(){ borrador=null; borradorDueno=null; };
  /* → true si la frase era cosa suya (contesta por `ui.pinta`); false: que conteste la ayuda. */
  A.api.responde=function(texto, ui){
    const s=A.st&&A.st.current;
    if(!s||!A.set) return false;
    if(borrador&&borradorDueno!==s._historyOwner){ borrador=null; borradorDueno=null; }
    const r=A.api.interpreta(texto,s,undefined,borrador);
    if(r) trata(r,ui,s._historyOwner);
    return !!r;
  };
})();
