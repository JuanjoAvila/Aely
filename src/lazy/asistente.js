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
      as_mal_nombre:"Dime un nombre corto para identificarla."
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
      as_mal_nombre:"Give me a short name for it."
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
      as_mal_nombre:"Digues-me un nom curt per identificar-la."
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
  const NUM_TOK="([-+]?\\d[\\d.,]*\\d|[-+]?\\d)";
  const EUR_OPT="(?:\\s*(?:€|euros?|eur))?";
  const RE_ALTA_DEUDA=new RegExp("^[\\s¿¡]*"+MODAL_PREF+VERBO_ALTA+"\\s+"+ART_OPT+"(?:"+NUM_TOK+EUR_OPT+"\\s+)?(?:deuda|prestamo|credito|hipoteca|financiacion|debt|loan|mortgage|credit|deute|prestec|hipoteca)\\b");
  const RE_ALTA_META=new RegExp("^[\\s¿¡]*"+MODAL_PREF+VERBO_ALTA+"\\s+"+ART_OPT+"(?:"+NUM_TOK+EUR_OPT+"\\s+)?(?:meta|objetivo(?:\\s+de\\s+ahorro)?|hucha|goal|savings?\\s+goal|objectiu(?:\\s+d\\s+estalvi)?|guardiola)\\b");
  const RE_AHORRAR=new RegExp("^[\\s¿¡]*"+MODAL_PREF+"(?:ahorrar|save(?:\\s+up)?|estalviar)\\b");
  const RE_NEG_ALTA=/\b(?:no|not|dont|don t|do not|never|nunca|mai|tampoco|tampoc|ni)\b/;

  // Usa la misma lectura de importes de la app (`importeLeido`): 12.500 → 12500; lo ilegible → null.
  function leeEuro(raw){
    const s=String(raw==null?"":raw).replace(/\b(?:euros?|eur)\b/gi,"").trim();
    const n=importeLeido(s);
    return n!=null&&n>0?n:null;
  }
  function leeEuroCero(raw){
    const s=String(raw==null?"":raw).replace(/\b(?:euros?|eur)\b/gi,"").trim();
    const n=importeLeido(s);
    return n!=null&&n>=0?n:null;
  }
  function borraTrozo(mask, start, len){
    return mask.slice(0,start)+" ".repeat(len)+mask.slice(start+len);
  }
  function limpiaNombre(orig, mask){
    // Conserva los caracteres originales donde `mask` no se borró.
    let s="";
    for(let i=0;i<orig.length;i++) s+=mask[i]===" "?" ":orig[i];
    s=s.replace(/[¿¡?!,;:.()\[\]{}€]+/g," ").replace(/\s+/g," ").trim();
    // Quita conectores iniciales («con mi hermano» → «Mi hermano», «para un viaje» → «Viaje»).
    for(let k=0;k<4;k++){
      const prev=s;
      s=s.replace(/^(?:con|para|por|de|del|a|al|en|y|e|o|with|for|to|from|of|about|named|called|llamada|llamado|amb|per a|per al|per|anomenat|anomenada)\s+/i,"");
      s=s.replace(/^(?:un|una|unos|unas|a|an)\s+/i,"");
      s=s.replace(/\s+(?:de|del|para|con|en|a|al|y|e|por|for|with|in|of|to|amb|per|per a)$/i,"");
      if(s===prev) break;
    }
    s=s.trim();
    if(!s||!/[a-zA-Z0-9\u00C0-\u024F]/.test(s)) return "";
    return cap1(s.slice(0,80));
  }
  function mesFuturo(mNum, yStr, ahora){
    const hoy=new Date(ahora), Y=hoy.getFullYear(), M=hoy.getMonth()+1;
    const y=yStr?+yStr:(mNum>=M?Y:Y+1);
    return y+"-"+String(mNum).padStart(2,"0");
  }
  function extraeDeuda(texto, ahora, prefLen){
    const orig=String(texto||"").normalize("NFC"), p=plano1a1(orig);
    let mask=p, malImporte=false;
    const d={};
    if(prefLen>0) mask=borraTrozo(mask,0,prefLen);
    // 1. Interés explícito (%)
    mask=mask.replace(/(?:(?:al|a un|at|con|with|amb)\s+)?(\d+(?:[.,]\d+)?)\s*%(?:\s*(?:tin|tae|de interes|interes|interest))?/g,function(m,n){
      const v=planEditNumber(n,true);
      if(v!=null&&v>=0&&v<=100&&d.apr==null) d.apr=v;
      return " ".repeat(m.length);
    });
    // 2. Día de cobro explícito
    mask=mask.replace(/\b(?:el\s+)?(?:dia|day)\s+(\d{1,2})\b(?!\s*(?:€|euros?|eur|meses|mesos|months|anos|anys|years|%))/g,function(m,n){
      const v=parseInt(n,10);
      if(v>=1&&v<=31&&d.day==null) d.day=v;
      return " ".repeat(m.length);
    });
    // 3. Plazo explícito (meses / cuotas / años)
    mask=mask.replace(/(?:\b(?:en|a|de|durante|for|over|per)\s+)?(\d+)\s*(meses|mesos|months|cuotas|quotes|instalments|installments|anos|anys|years)\b/g,function(m,n,u){
      const v=parseInt(n,10), mul=/^(?:anos|anys|years)$/.test(u)?12:1;
      if(v>0&&v*mul<=600&&d.months==null) d.months=v*mul;
      return " ".repeat(m.length);
    });
    // 4. Cuota mensual explícita
    const reCuota1=new RegExp("(?:\\b(?:cuota(?:\\s+mensual|\\s+al\\s+mes)?(?:\\s+de)?|quota(?:\\s+mensual|\\s+al\\s+mes)?(?:\\s+de)?|pagando|paying|pagant|pago(?:\\s+de)?)\\s+)"+NUM_TOK+EUR_OPT+"(?:\\s*(?:\\/|\\s+)?(?:al\\s+mes|cada\\s+mes|mensuales?|per\\s+month|a\\s+month|monthly|mes|mo))?\\b","g");
    mask=mask.replace(reCuota1,function(m,n){
      const v=leeEuro(n);
      if(v==null) malImporte=true; else if(d.monthly==null) d.monthly=v;
      return " ".repeat(m.length);
    });
    const reCuota2=new RegExp(NUM_TOK+EUR_OPT+"\\s*(?:\\/?\\s*(?:al\\s+mes|cada\\s+mes|mensuales?|per\\s+month|a\\s+month|monthly)|\\/\\s*(?:mes|mo|m))\\b","g");
    mask=mask.replace(reCuota2,function(m,n){
      const v=leeEuro(n);
      if(v==null) malImporte=true; else if(d.monthly==null) d.monthly=v;
      return " ".repeat(m.length);
    });
    // 5. Importe total (puede estar también en el prefijo inglés «add a 3,000 € debt»)
    const reTotal=new RegExp("(?:\\b(?:de|por|of|for|per)\\s+)?"+NUM_TOK+EUR_OPT+"(?![\\d.,])","g");
    mask=mask.replace(reTotal,function(m,n){
      const v=leeEuro(n);
      if(v==null) malImporte=true; else if(d.value==null) d.value=v;
      return " ".repeat(m.length);
    });
    if(d.value==null&&prefLen>0){
      const pm=new RegExp(NUM_TOK+EUR_OPT).exec(p.slice(0,prefLen));
      if(pm){ const v=leeEuro(pm[1]); if(v==null) malImporte=true; else d.value=v; }
    }
    const nombre=limpiaNombre(orig,mask);
    if(nombre) d.name=nombre;
    return {datos:d, malImporte:malImporte};
  }
  function extraeMeta(texto, ahora, prefLen){
    const orig=String(texto||"").normalize("NFC"), p=plano1a1(orig);
    let mask=p, malImporte=false;
    const d={};
    if(prefLen>0) mask=borraTrozo(mask,0,prefLen);
    // 1. Fecha objetivo (mes futuro o YYYY-MM / MM/YYYY)
    mask=mask.replace(/\b(20\d\d)[\/-](0?[1-9]|1[0-2])\b/g,function(m,y,mo){
      if(!d.deadline) d.deadline=y+"-"+String(+mo).padStart(2,"0");
      return " ".repeat(m.length);
    });
    mask=mask.replace(/\b(0?[1-9]|1[0-2])[\/-](20\d\d)\b/g,function(m,mo,y){
      if(!d.deadline) d.deadline=y+"-"+String(+mo).padStart(2,"0");
      return " ".repeat(m.length);
    });
    const reMes=new RegExp("(?:\\b(?:en|para|antes\\s+de|hasta|by|in|for|al|pel|per\\s+al|per\\s+a|fins\\s+al?)\\s+)?\\b("+MES_LARGO_RE+"|may)\\b(?:\\s+(?:de|del|of)\\s+)?(?:\\s*(20\\d\\d)\\b)?","g");
    mask=mask.replace(reMes,function(m,mn,y){
      if(!d.deadline&&MES_DE[mn]) d.deadline=mesFuturo(MES_DE[mn],y,ahora);
      return " ".repeat(m.length);
    });
    // 2. Aportación mensual explícita
    const reMesAmt=new RegExp(NUM_TOK+EUR_OPT+"\\s*(?:\\/?\\s*(?:al\\s+mes|cada\\s+mes|mensuales?|per\\s+month|a\\s+month|monthly)|\\/\\s*(?:mes|mo|m))\\b","g");
    mask=mask.replace(reMesAmt,function(m,n){
      const v=leeEuro(n);
      if(v==null) malImporte=true; else if(d.monthly==null) d.monthly=v;
      return " ".repeat(m.length);
    });
    // 3. Ya ahorrado explícito
    const reSaved=new RegExp("\\b(?:ya\\s+tengo|tengo|llevo|ya\\s+ahorrado|ahorrado|saved|already\\s+have|have\\s+saved|ja\\s+tinc|porto|estalviat)\\s+"+NUM_TOK+EUR_OPT,"g");
    mask=mask.replace(reSaved,function(m,n){
      const v=leeEuroCero(n);
      if(v==null) malImporte=true; else if(d.saved==null) d.saved=v;
      return " ".repeat(m.length);
    });
    // 4. Objetivo total
    const reTarget=new RegExp("(?:\\b(?:de|por|of|for|per)\\s+)?"+NUM_TOK+EUR_OPT+"(?![\\d.,])","g");
    mask=mask.replace(reTarget,function(m,n){
      const v=leeEuro(n);
      if(v==null) malImporte=true; else if(d.target==null) d.target=v;
      return " ".repeat(m.length);
    });
    if(d.target==null&&prefLen>0){
      const pm=new RegExp(NUM_TOK+EUR_OPT).exec(p.slice(0,prefLen));
      if(pm){ const v=leeEuro(pm[1]); if(v==null) malImporte=true; else d.target=v; }
    }
    const nombre=limpiaNombre(orig,mask);
    if(nombre) d.name=nombre;
    return {datos:d, malImporte:malImporte};
  }

  function proponeDeuda(s, datos){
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
    puntos.push(punto("as_p_cuenta",entOf(d.account).label));
    return propone("crearDeuda",{datos:datos,form:form},puntos);
  }
  function proponeMeta(s, datos){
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
    return propone("crearMeta",{datos:datos,form:form},puntos);
  }
  function siguienteDeuda(s, datos){
    if(!datos.name) return {frase:txt("as_cd_nombre"),borrador:{tipo:"deuda",paso:"nombre",datos:datos}};
    if(!(datos.value>0)) return {frase:txt("as_cd_importe",{nombre:datos.name}),borrador:{tipo:"deuda",paso:"importe",datos:datos}};
    if(!(datos.monthly>0)&&!(datos.months>0)) return {frase:txt("as_cd_cuota",{nombre:datos.name}),borrador:{tipo:"deuda",paso:"cuota",datos:datos}};
    const p=proponeDeuda(s,datos);
    return p||dice("as_ha_cambiado");
  }
  function siguienteMeta(s, datos){
    if(!datos.name) return {frase:txt("as_cm_nombre"),borrador:{tipo:"meta",paso:"nombre",datos:datos}};
    if(!(datos.target>0)) return {frase:txt("as_cm_objetivo",{nombre:datos.name}),borrador:{tipo:"meta",paso:"objetivo",datos:datos}};
    const p=proponeMeta(s,datos);
    return p||dice("as_ha_cambiado");
  }
  function sigueBorrador(texto, s, ahora, b){
    const q=normal(texto);
    if(CANCELAR_RE.test(q)) return {frase:txt("as_cancelado"),cancelar:true};
    const datos=Object.assign({},b.datos);
    if(b.tipo==="deuda"){
      if(b.paso==="nombre"){
        const ex=extraeDeuda(texto,ahora,0);
        if(ex.malImporte) return {frase:txt("as_mal_importe"),borrador:b};
        if(ex.datos.name) datos.name=ex.datos.name;
        if(ex.datos.value>0&&!datos.value) datos.value=ex.datos.value;
        if(ex.datos.monthly>0&&!datos.monthly) datos.monthly=ex.datos.monthly;
        if(ex.datos.months>0&&!datos.months) datos.months=ex.datos.months;
        if(ex.datos.day>0&&!datos.day) datos.day=ex.datos.day;
        if(ex.datos.apr!=null&&datos.apr==null) datos.apr=ex.datos.apr;
        if(!datos.name) return {frase:txt("as_mal_nombre"),borrador:b};
        return siguienteDeuda(s,datos);
      }
      if(b.paso==="importe"){
        const ex=extraeDeuda(texto,ahora,0);
        if(ex.malImporte||!(ex.datos.value>0)) return {frase:txt("as_mal_importe"),borrador:b};
        datos.value=ex.datos.value;
        if(ex.datos.monthly>0&&!datos.monthly) datos.monthly=ex.datos.monthly;
        if(ex.datos.months>0&&!datos.months) datos.months=ex.datos.months;
        if(ex.datos.day>0&&!datos.day) datos.day=ex.datos.day;
        if(ex.datos.apr!=null&&datos.apr==null) datos.apr=ex.datos.apr;
        return siguienteDeuda(s,datos);
      }
      if(b.paso==="cuota"){
        const ex=extraeDeuda(texto,ahora,0);
        if(ex.malImporte) return {frase:txt("as_mal_cuota"),borrador:b};
        // Un número suelto en este paso es la cuota al mes (p. ej. «100» o «100 €»).
        if(ex.datos.monthly>0) datos.monthly=ex.datos.monthly;
        else if(ex.datos.value>0&&!ex.datos.months) datos.monthly=ex.datos.value;
        if(ex.datos.months>0) datos.months=ex.datos.months;
        if(ex.datos.day>0&&!datos.day) datos.day=ex.datos.day;
        if(ex.datos.apr!=null&&datos.apr==null) datos.apr=ex.datos.apr;
        if(!(datos.monthly>0)&&!(datos.months>0)) return {frase:txt("as_mal_cuota"),borrador:b};
        return siguienteDeuda(s,datos);
      }
    }
    if(b.tipo==="meta"){
      if(b.paso==="nombre"){
        const ex=extraeMeta(texto,ahora,0);
        if(ex.malImporte) return {frase:txt("as_mal_importe"),borrador:b};
        if(ex.datos.name) datos.name=ex.datos.name;
        if(ex.datos.target>0&&!datos.target) datos.target=ex.datos.target;
        if(ex.datos.deadline&&!datos.deadline) datos.deadline=ex.datos.deadline;
        if(ex.datos.monthly>0&&!datos.monthly) datos.monthly=ex.datos.monthly;
        if(ex.datos.saved>0&&!datos.saved) datos.saved=ex.datos.saved;
        if(!datos.name) return {frase:txt("as_mal_nombre"),borrador:b};
        return siguienteMeta(s,datos);
      }
      if(b.paso==="objetivo"){
        const ex=extraeMeta(texto,ahora,0);
        if(ex.malImporte||!(ex.datos.target>0)) return {frase:txt("as_mal_importe"),borrador:b};
        datos.target=ex.datos.target;
        if(ex.datos.deadline&&!datos.deadline) datos.deadline=ex.datos.deadline;
        if(ex.datos.monthly>0&&!datos.monthly) datos.monthly=ex.datos.monthly;
        if(ex.datos.saved>0&&!datos.saved) datos.saved=ex.datos.saved;
        return siguienteMeta(s,datos);
      }
    }
    return {frase:txt("as_cancelado"),cancelar:true};
  }
  function intentaCrear(texto, q, s, ahora){
    if(PREGUNTA_REAL.test(q)||BORRAR.test(q)) return null;
    const p=plano1a1(texto);
    const mDeuda=RE_ALTA_DEUDA.exec(p), mMeta=!mDeuda&&(RE_ALTA_META.exec(p)||RE_AHORRAR.exec(p));
    if(!mDeuda&&!mMeta){
      // Negación directa de crear deuda o meta («no añadas una deuda», «don't add a debt»).
      if(RE_NEG_ALTA.test(q)&&(RE_ALTA_DEUDA.test(p.replace(/^\s*(?:no|not|don'?t|do not|never|nunca|mai)\s+/,""))||RE_ALTA_META.test(p.replace(/^\s*(?:no|not|don'?t|do not|never|nunca|mai)\s+/,""))||RE_AHORRAR.test(p.replace(/^\s*(?:no|not|don'?t|do not|never|nunca|mai)\s+/,"")))) return dice("as_negacion");
      return null;
    }
    if(RE_NEG_ALTA.test(q)) return dice("as_negacion");
    if(mDeuda){
      const ex=extraeDeuda(texto,ahora,mDeuda[0].length);
      if(ex.malImporte) return dice("as_mal_importe");
      return siguienteDeuda(s,ex.datos);
    }
    const ex=extraeMeta(texto,ahora,mMeta[0].length);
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
