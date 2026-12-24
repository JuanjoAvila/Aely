/* CALENDARIO DE SUSCRIPCIONES, las cuentas (Gastos › Suscripciones, 23/12/2026). Va delante de
   calendario-subs.js en el mismo fichero publicado; aquí no se pinta nada y las pruebas lo cargan solo.
   No hay motor nuevo: qué se repite lo dice `detectSubscriptions`, qué está pagado `fixedPaymentState`, y
   el importe y el día de un recibo `occAmountIn` y `dayIn`, para que nunca diga otra cosa que Recibos.
   Lo que no se sabe es null y se pinta «—»: no suma. Mirar no guarda nada. */

/* Suscripción es lo que puede dejar mañana sin que pase nada; móvil, luz, agua, seguro o alquiler son
   recibos. Manda lo que él marcó, luego la categoría si dice algo, y si es genérica el nombre: el
   clasificador pone «ocio» a Netflix y «recibos» a una telefónica. La lista nombra servicios, no marcas que
   también cobran compras o permanencias (Apple, Google, Adobe): esas se preguntan, igual que cuando la
   categoría y el nombre se contradicen. → "sub", "recibo" o null (no se sabe). */
var CS_CAT={agua:"recibo",luz:"recibo",gas:"recibo",telefonia:"recibo",seguros:"recibo",vivienda:"recibo",
  tasas:"recibo",suscripciones:"sub",gaming:"sub",ia:"sub"};
var CS_GENERICA={ocio:1,recibos:1,otros:1};
var CS_SUB=/\b(netflix|spotify|disney|disneyplus|hbo|hbomax|prime video|primevideo|amazon prime|amznprime|youtube|youtubepremium|icloud|apple music|apple tv|google one|google storage|dropbox|onedrive|microsoft 365|office 365|microsoft365|playstation|psn|xbox|nintendo|dazn|movistar plus|filmin|audible|kindle|twitch|crunchyroll|deezer|tidal|openai|chatgpt|claude ai|anthropic|canva|notion|strava|duolingo|basic fit|basicfit|mcfit|gimnasio|gym|fitness|patreon|nordvpn|1password|skyshowtime|storytel)\b/;
var CS_REC=/\b(movistar|vodafone|orange|yoigo|masmovil|pepephone|lowi|digi|o2|simyo|jazztel|euskaltel|adamo|finetwork|mapfre|linea directa|allianz|axa|mutua|generali|zurich|sanitas|adeslas|dkv|asisa|securitas|prosegur|verisure|iberdrola|endesa|naturgy|octopus|holaluz|totalenergies|aigues|aguas|alquiler|comunidad|hipoteca|ayuntamiento|ibi|seguro|seguros)\b/;
function csTipo(nombre,cat,tipo){
  if(tipo==="sub"||tipo==="recibo") return tipo;
  const n=recNorm(nombre);
  // «Movistar Plus» antes que «Movistar»: el nombre de la suscripción es el más largo.
  const dice=CS_SUB.test(n)?"sub":CS_REC.test(n)?"recibo":null;
  if(CS_CAT[cat]) return !dice||dice===CS_CAT[cat]?CS_CAT[cat]:null;
  if(cat&&!CS_GENERICA[cat]) return null;
  return dice||(cat==="recibos"?"recibo":null);
}

var CS_DIA=864e5;
/* LO QUE ÉL CONTESTÓ va en `subsDentro`, cada respuesta con su id y su hora (`en`), y manda la última: dos móviles
   sin red que digan cosas distintas acaban con las dos respuestas en la lista, y con «la primera que aparezca»
   ganaba quien antes sincronizaba. Lo que es un recibo (`fijo` y `tipo`) también va aquí y no en el propio recibo:
   allí una versión de antes lo borraba al guardar, y llevar la contraria abría un aviso de choque en Plan. */
function csUltima(s,vale){
  return (s.subsDentro||[]).reduce(function(u,d){ return d&&vale(d)&&(!u||(d.en||0)>(u.en||0)||(d.en||0)===(u.en||0)&&String(d.id)>String(u.id))?d:u; },null);
}
function csTipoFijo(s,f){ const d=csUltima(s,function(d){ return d.tipo&&d.fijo===f.id; }); return csTipo(f.name,f.category,d&&d.tipo); }
function csYm(y,m){ return y*12+m-1; }
function csAM(ym){ return {y:Math.floor(ym/12), m:ym%12+1}; }
function csYmDe(ds){ ds=diaMadrid(ds); return Number(ds.slice(0,4))*12+Number(ds.slice(5,7))-1; }
function csFin(ym){ const a=csAM(ym); return new Date(a.y,a.m,0).getDate(); }
function csCent(x){ return Math.round(Number(x)*100); }
function csPone(m,k,v){ const a=m.get(k); if(a) a.push(v); else m.set(k,[v]); }

/* LAS DECISIONES SON DE UNA SERIE, NO DE SU TURNO. `detectSubscriptions` da la clave pelada a la más cara del
   comercio: si llega otra más cara se la queda ella, y un «gasto suelto» de la de 9,99 € escondía la nueva.
   Por eso se guarda además la clave con el importe cobrado, y esa manda: es de quien haya cobrado ese importe.
   La pelada sola (lo guardado hasta hoy, y lo que lee un móvil sin actualizar) vale como siempre. */
function csClave(x){ return x.mkey+"#"+csCent(x.ultimo); }
function csEs(x,clave){
  const p=/^(.*)#(\d+)$/.exec(clave||"");
  return x.claves.indexOf(clave)>=0||!!p&&p[1]===x.mkey&&x.filas.some(function(r){ return csCent(r.amount)===+p[2]; });
}
function csDecididas(x,claves){
  const con=claves.filter(function(k){ return k.indexOf(x.mkey+"#")===0; });
  return (con.length?con:claves).filter(function(k){ return csEs(x,k); });
}
/* «¿Es la misma?»: lo que contestó, en `subsDentro` con `misma` (true o false) y la clave de la serie; al otro
   lado, un recibo o la clave de otra serie. → true, false o null (sin contestar). */
function csDicho(s,x,f,y){ return csUltima(s,function(d){ return d.misma!=null&&csEs(x,d.clave)&&(f?d.recibo===f.id:!!d.con&&csEs(y,d.con)); }); }
function csMisma(s,x,f,y){ const d=csDicho(s,x,f,y); return d?!!d.misma:null; }
/* Dentro de otra suscripción (`va.ref`: la entrada o la serie de la que cuelga). `recibo` guarda además el recibo del que sale
   el día, para una versión que no sepa de `va`; si allí la movieron de recibo ya no coincide con `va.r`, y manda lo que dijo. */
function csVa(d){ return d.va&&d.va.ref&&(d.recibo||"")===(d.va.r||"")?d.va.ref:""; }
/* Qué suscripción es y dentro de qué; vacío si la entrada es una respuesta y no una suscripción. La de en medio va por lo que
   es y no por su id: apuntada en dos móviles son dos ids y una sola suscripción. */
function csDentro(l,d,van){
  if(!d.id||!d.nombre||d.misma!=null) return "";
  const v=csVa(d), n=catKey(d.nombre)+"|"; van=(van||[]).concat(d.id);
  if(!v) return n+(d.recibo||"");
  const p=v.indexOf("d:")===0&&van.indexOf(v.slice(2))<0?(l||[]).find(function(o){ return o&&"d:"+o.id===v; }):null;
  return n+"("+(p?csDentro(l,p,van):v)+")";
}
/* Recibos que suelen traer suscripciones: móvil, internet y tele. Por la categoría o, si no dice nada, por el nombre; el seguro
   del móvil y la alarma no traen ninguna. */
var CS_LINEA=/\b(movistar|vodafone|orange|yoigo|mas ?movil|pepephone|pepemobile|lowi|digi|o2|simyo|jazztel|euskaltel|telecable|adamo|finetwork|avatel|parlem|lebara|lycamobile|llamaya|telefonica|xfera|movil|moviles|mobil|mobile|telefono|telefon|phone|fibra|fibre|internet|wifi|adsl|broadband|tele|tv|television|televisio)\b/;
var CS_NOLINEA=/\b(alarma|alarm|seguro|seguros|asseguranca|insurance|prosegur|securitas|verisure)\b/;
function csLinea(f){ const n=recNorm(f.name); return !CS_NOLINEA.test(n)&&(f.category==="telefonia"||!CS_CAT[f.category]&&CS_LINEA.test(n)); }
// Bancos conocidos y distintos: no es la misma, se parezca lo que se parezca.
function csOtroBanco(a,b){ return !!a&&!!b&&a!==b; }
/* ¿Salen de la misma cuenta? true, false o null si no se sabe. El banco no basta: con dos cuentas en el mismo, una
   compra de 19,99 € en la otra pasaba por ser el cobro nuevo de la de 12,99 € (Chatin, 23/12). */
function csCuenta(a,b){
  if(csOtroBanco(expenseBankOf(a),expenseBankOf(b))) return false;
  const x=accountIbanKey(a.obAcc), y=accountIbanKey(b.obAcc);
  return x&&y?x===y:null;
}
// Una retención puede quedarse en nada o entrar por otro importe: ni es un cobro ni enseña un precio.
function csFirme(e){ return !e.obPending&&!obIsPending(e); }
/* Los cobros que son de la serie: `detectSubscriptions` junta por importe (10 %) sin mirar la cuenta ni si es firme.
   Cuando los dos últimos cobraron lo mismo hay un precio, y uno suelto con otro no es suyo, cambie poco o mucho:
   puede ser una compra (Chatin, 23/12). Hacen falta dos seguidos sin el de antes; de otra cuenta, tres. */
function csFijo(filas){ const n=filas.length; return n>1&&csCent(filas[n-1].amount)===csCent(filas[n-2].amount); }
function csSuyas(filas){
  const firmes=filas.filter(function(r){ return csFirme(r.e); }), van=[], medio=CS_DIA/2;
  // Todas retenidas: hay suscripción que anunciar y ningún cobro (`deMes`).
  if(!firmes.length) return filas;
  firmes.forEach(function(r){
    const u=van[van.length-1], de=function(o){ return csCent(o.amount)===csCent(u.amount); };
    if(!u||de(r)) return van.push(r);
    const fijo=csFijo(van), suyos=firmes.filter(function(o){ return csCuenta(o.e,r.e)!==false; });
    if(csCuenta(u.e,r.e)===false){
      if(suyos.filter(function(o){ return !de(o)&&(!fijo||o.ms>=r.ms); }).length>=3) van.push(r);
      return;
    }
    if(!fijo) return van.push(r);
    const tras=suyos.filter(function(o){ return o!==r&&o.ms>=r.ms-medio&&csCuenta(u.e,o.e)!==false; });
    const sig=tras.find(function(o){ return o.ms-r.ms>medio; });
    if(sig&&!tras.some(function(o){ return de(o)&&o.ms<=sig.ms+medio; })) van.push(r);
  });
  return van;
}
/* Lo que cobra: el de en medio de los tres últimos, que es lo que decía la lista de antes. Lo anual, el último: no se
   espera otro año para creérselo. */
function csPrecio(x){
  if(x.per==="anio") return x.filas[x.filas.length-1].amount;
  const l=x.filas.slice(-3).map(function(r){ return r.amount; }).sort(function(a,b){ return a-b; });
  return l[Math.floor((l.length-1)/2)];
}

/* Las series del banco, con dos arreglos que a la lista de antes no le hacían falta y a un calendario sí:
   · una subida de precio parte los cobros en dos series del mismo comercio: si una acaba donde empieza la
     otra, en la misma cuenta, es la misma y la vieja no se sigue anunciando. Si coinciden en el tiempo o son
     de cuentas distintas son dos, cada una con sus cobros; si solo se pisan en el cambio (prorrata), dos y se
     pregunta;
   · dos cobros seguidos con el precio nuevo aún no forman serie: alargan la de antes si son de su cuenta. Uno solo
     puede ser una compra, y no le cambia el precio. */
function csSeries(s, subs, corte){
  const expenses=s.expenses;
  const porTienda=new Map();
  (subs||[]).forEach(function(sp){
    csPone(porTienda,sp.mkey||sp.key,{key:sp.key,claves:[sp.key],mkey:sp.mkey||sp.key,nombre:sp.name,cat:sp.cat,per:sp.per,cada:sp.cada||1,visto:sp.lastMs||0,
      filas:csSuyas((sp.todos||sp.ult).slice().sort(function(a,b){ return a.ms-b.ms; }))});
  });
  const sueltas=new Map(), usadas=new Set();
  porTienda.forEach(function(l){ l.forEach(function(x){ x.filas.forEach(function(r){ usadas.add(r.e); }); }); });
  (expenses||[]).forEach(function(e){
    if(!e||!(e.amount>0)||usadas.has(e)||e.reciboId||e.debtId||e.possibleDup||e.autoGemelo||CAT_NEUTRAS[e.category]||e.category==="ingreso") return;
    const k=catKey(e.merchant); if(!porTienda.has(k)) return;
    const ms=dateMs(e.date); if(isFinite(ms)) csPone(sueltas,k,{ms:ms,amount:e.amount,e:e});
  });
  const out=[];
  porTienda.forEach(function(l,k){
    const d=function(x){ return (x.per==="mes"?30.44:x.per==="semana"?7:365.25)*x.cada; };
    // Cuántos periodos hay de `a` a `b`; 0 si no caen en un periodo entero.
    const pasos=function(x,a,b){
      const n=Math.round((b-a)/CS_DIA/d(x)), tol=x.per==="semana"?2:x.per==="mes"?5:20;
      return n>=1&&n<=3&&Math.abs((b-a)/CS_DIA-n*d(x))<=tol+n-1?n:0;
    };
    const ult=function(x){ return x.filas[x.filas.length-1]; }, cerca=function(a,b){ return b>=a*0.6&&b<=a*1.6; };
    const casa=function(v,r){ return pasos(v,ult(v).ms,r.ms)&&cerca(ult(v).amount,r.amount)&&csCuenta(ult(v).e,r.e); };
    const junta=function(de,x){
      de.filas=de.filas.concat(x.filas).sort(function(a,b){ return a.ms-b.ms; });
      de.claves=x.claves.concat(de.claves); de.key=x.key; de.cada=x.cada; de.visto=Math.max(de.visto,x.visto); de.nombre=x.nombre; de.cat=x.cat;
    };
    l.sort(function(a,b){ return a.filas[0].ms-b.filas[0].ms; });
    const series=[];
    l.forEach(function(x){
      const de=series.filter(function(v){ return v.per===x.per&&csMisma(s,x,null,v)!==false&&(csMisma(s,x,null,v)||x.filas.length>1&&csFirme(x.filas[0].e)&&casa(v,x.filas[0])); })
        .sort(function(a,b){ return Math.abs(ult(a).amount-x.filas[0].amount)-Math.abs(ult(b).amount-x.filas[0].amount); })[0];
      if(!de) return series.push(x);
      junta(de,x);
    });
    const resto=(sueltas.get(k)||[]).sort(function(a,b){ return a.ms-b.ms; });
    resto.forEach(function(r){
      // Ese importe ya se cobraba a la vez que ella: no es su precio nuevo.
      const de=series.filter(function(v){ return csFirme(r.e)&&casa(v,r)&&(recAmtClose(ult(v).amount,r.amount)&&(!csFijo(v.filas)||csCent(ult(v).amount)===csCent(r.amount))||resto.some(function(o){ return csFirme(o.e)&&csCuenta(r.e,o.e)&&recAmtClose(o.amount,r.amount)&&pasos(v,r.ms,o.ms); }))
        &&!resto.some(function(o){ return !v.filas.includes(o)&&o.ms<=ult(v).ms&&recAmtClose(o.amount,r.amount); }); })
        .sort(function(a,b){ return Math.abs(ult(a).amount-r.amount)-Math.abs(ult(b).amount-r.amount); })[0];
      if(de) de.filas.push(r);
    });
    /* El cobro suelto con otro precio no cambia el previsto (Chatin, 23/12), pero su mes está pagado: sin esto la que sube de 12,99 a
       13,99 salía por pagar con el cargo ya hecho. Hasta un 10 % o 0,50 €, como junta el detector, y solo si no puede ser de otra. */
    const parece=function(v,r){ const u=ult(v); return csFirme(r.e)&&csCuenta(u.e,r.e)!==false&&Math.abs(csCent(u.amount)-csCent(r.amount))<=Math.max(50,csCent(u.amount)/10); };
    const libres=resto.filter(function(r){ return !series.some(function(v){ return v.filas.includes(r); }); });
    series.forEach(function(x){ x.restos=libres.filter(function(r){ return parece(x,r)&&!series.some(function(v){ return v!==x&&parece(v,r); }); }); });
    series.forEach(function(x){
      x.lastMs=Math.max(ult(x).ms,x.visto); x.ultimo=csPrecio(x);
      // Viva con la misma vara que `detectSubscriptions`, ya con los cobros añadidos.
      x.viva=x.per==="mes"?x.lastMs>=corte.mes:x.lastMs>=corte.hoy-(x.per==="semana"?21:400)*CS_DIA;
      out.push(x);
    });
    // La nueva empezó cuando la vieja daba su último cobro: puede ser un cambio de precio o dos a la vez.
    series.forEach(function(x){
      x.duda=series.find(function(v){
        const pisa=(v.lastMs-x.filas[0].ms)/CS_DIA/d(v);
        return v!==x&&v.per===x.per&&v.viva&&v.filas[0].ms<x.filas[0].ms&&pisa>-0.5&&pisa<1.5&&cerca(v.ultimo,x.ultimo)
          &&csCuenta(ult(v).e,ult(x).e)!==false&&csMisma(s,x,null,v)==null;
      })||null;
      // Seguidas y con un precio parecido, pero sin saberse la cuenta: no se unen, y su recibo sí las reúne (`csEnlaces`).
      x.sigue=series.find(function(v){ return v!==x&&v.per===x.per&&pasos(v,ult(v).ms,x.filas[0].ms)&&cerca(ult(v).amount,x.filas[0].amount)&&csCuenta(ult(v).e,x.filas[0].e)==null&&csMisma(s,x,null,v)==null; })||null;
    });
  });
  return out;
}

/* A qué recibo corresponde cada serie: si se llama igual, si alguna fila suya lleva su marca o si el motor lo da
   por pagado con ella (lo que ya hace `subsDeRecibos`). Parecerse en una palabra, los céntimos y el día NO es ser
   la misma: «Música Alfa» y «Música Beta» son dos y al unirlas se perdía una (Chatin, 23/12). Salen las dos y se
   pregunta, salvo que ya contestara o que el banco sea otro.
   → Map(serie → recibo), Map(serie → recibo por el que preguntar) y el Set de series que sobran. */
function csEnlaces(s, series, hoy){
  const fijos=(s.fixed||[]).filter(Boolean), porId=new Map(), tiendas=new Map(), filas=new Map();
  fijos.forEach(function(f){ porId.set(f.id,f); csPone(tiendas,catKey(f.name),f); });
  const liga=function(x,f){
    if(!f) return;
    csPone(filas,f.id,x);
    [x.merchant,x.obName].forEach(function(n){ const k=catKey(n), l=k&&tiendas.get(k); if(k&&(!l||l.indexOf(f)<0)) csPone(tiendas,k,f); });
  };
  (s.expenses||[]).forEach(function(x){ if(x&&x.reciboId&&cargoDeRecibo(x,s)) liga(x,porId.get(x.reciboId)); });
  if(fijos.length&&series.length){
    const de=new Map();
    for(let i=0;i<3;i++){
      const a=csAM(hoy.ym-i);
      paymentEvidenceUI(s,a.y,a.m,i?csFin(hoy.ym-i):hoy.d).byExpense.forEach(function(rel,id){ if(rel&&rel.kind==="fixed") de.set(id,rel.id); });
    }
    if(de.size) (s.expenses||[]).forEach(function(x){ if(x&&de.has(x.id)&&x.reciboId!==de.get(x.id)) liga(x,porId.get(de.get(x.id))); });
  }
  const enlace=new Map(), sobran=new Set(), porTienda=new Map();
  series.forEach(function(x){ csPone(porTienda,x.mkey,x); });
  const cercaDia=function(f,x){ return !!dayIn(f)&&Math.abs(dayIn(f)-csDia(x.filas))<=3; };
  porTienda.forEach(function(l,k){
    const fs=tiendas.get(k);
    if(!fs) return;
    // Un comercio que cobra dos cosas: cada serie con el recibo del importe más cercano, uno a uno. Si solo cobra
    // una puede haber cambiado de precio, pero con otro importe Y otro día es otra cosa.
    const pares=[];
    l.forEach(function(x){ fs.forEach(function(f){ const b=fixedBancoIn(f,hoy.m,hoy.y); if(recAmtClose(b,x.ultimo)||l.length===1&&(cercaDia(f,x)||x.filas.some(function(r){ return (filas.get(f.id)||[]).indexOf(r.e)>=0; }))) pares.push([Math.abs(b-x.ultimo),x,f]); }); });
    const dados=new Set();
    pares.sort(function(a,b){ return a[0]-b[0]; }).forEach(function(p){ if(!enlace.has(p[1])&&!dados.has(p[2])){ enlace.set(p[1],p[2]); dados.add(p[2]); } });
    // La que quizá solo cambió de precio va con su recibo, como iba: preguntada aparte se contaría dos veces.
    l.forEach(function(x){ const v=x.sigue; if(!v||enlace.has(x)===enlace.has(v)) return; if(enlace.has(v)) enlace.set(x,enlace.get(v)); else enlace.set(v,enlace.get(x)); });
    l.forEach(function(x){ if(!enlace.has(x)) sobran.add(x); });
  });
  const duda=new Map(), conSuya=new Set(filas.keys()); enlace.forEach(function(f){ conSuya.add(f.id); });
  series.forEach(function(x){
    if(enlace.has(x)) return;
    // Si en cada móvil dijo un recibo distinto, el último que dijo.
    const u=csUltima(s,function(d){ return d.misma&&porId.has(d.recibo)&&csDicho(s,x,porId.get(d.recibo))===d; }), dicho=u&&porId.get(u.recibo);
    if(dicho){ enlace.set(x,dicho); sobran.delete(x); conSuya.add(dicho.id); }
  });
  series.forEach(function(x){
    if(enlace.has(x)||sobran.has(x)) return;
    const f=fijos.find(function(f){ return !conSuya.has(f.id)&&recNameMatch(f.name,x.nombre)&&csCent(fixedBancoIn(f,hoy.m,hoy.y))===csCent(x.ultimo)
      &&cercaDia(f,x)&&!csOtroBanco(expenseBankOf(x.filas[x.filas.length-1].e),f.account)&&csMisma(s,x,f)==null; });
    if(f) duda.set(x,f);
  });
  return {enlace:enlace, duda:duda, sobran:sobran, filas:filas, porId:porId};
}
// El día en que suele cobrar: el mayor de los tres últimos, que un 31 cobrado el 30 vuelva al 31. Si el último cae en otra
// parte del mes es que ha cambiado de día, y manda él (una sola vez del 1 al 4 puede ser el de fin de mes, que se retrasó).
// En lo que no es de cada mes (`lento`) basta con que uno de los seis fuera de fin de mes: el banco cobra tarde, nunca antes.
function csDia(filas,lento){
  const dias=function(n){ return filas.slice(-n).map(function(r){ return recDay(r.e.date)||0; }); };
  const l=dias(3), u=l[l.length-1], tarde=u<=4&&(lento||l.filter(function(x){ return x<=4; }).length===1);
  return (lento&&tarde?dias(6):l).reduce(function(d,x){ return Math.abs(x-u)<=4||(tarde&&x>=26)?Math.max(d,x):d; },u)||null;
}
// El mes que cobró la última vez: el del 31 que entró el 2 es el de antes, y de él cuentan los bimestrales y el anual.
function csMes(filas){ const f=String(filas[filas.length-1].e.date), k=csYmDe(f); return recDay(f)<=4&&csDia(filas,true)>=26?k-1:k; }
function csLento(x){ return x.per==="anio"||x.cada>1; }

/* EL MODELO: qué suscripciones hay y qué cobra cada mes. `subs` = `detectSubscriptions(...)`, que Gastos ya
   tiene calculado. Cada mes se calcula al pedirlo y se guarda. */
function csModelo(s, subs, ahora){
  const p=madridYmdParts(ahora!=null?ahora:Date.now()), hoy={y:p.y,m:p.m,d:p.d}; hoy.ym=csYm(hoy.y,hoy.m);
  const corte={hoy:new Date(hoy.y,hoy.m-1,hoy.d).getTime(), mes:new Date(hoy.y,hoy.m-3,1).getTime()};
  const series=csSeries(s,subs,corte), en=csEnlaces(s,series,hoy);
  const fuera=s.subsDismissed||[], bajas=s.subsBaja||{}, items=[], porFijo=new Map();
  en.enlace.forEach(function(f,x){ csPone(porFijo,f.id,x); });
  const deFijo=function(f){
    const vistas=new Set(), filas=[];
    (porFijo.get(f.id)||[]).forEach(function(x){ x.filas.forEach(function(r){ if(!vistas.has(r.e)){ vistas.add(r.e); filas.push(r); } }); });
    (en.filas.get(f.id)||[]).forEach(function(e){ if(!vistas.has(e)&&e.amount>0){ vistas.add(e); filas.push({ms:dateMs(e.date),amount:e.amount,e:e}); } });
    // Con tres cobros al año no hay serie y el motor solo mira tres meses: los de antes, por nombre e importe.
    if(!porFijo.has(f.id)){
      const k=catKey(f.name), b=fixedBancoIn(f,hoy.m,hoy.y)||Number(f.amount);
      (s.expenses||[]).forEach(function(e){
        if(!e||vistas.has(e)||!(e.amount>0)||e.reciboId||e.debtId||e.possibleDup||e.autoGemelo||CAT_NEUTRAS[e.category]||e.category==="ingreso"||catKey(e.merchant)!==k||!recAmtClose(e.amount,b)) return;
        vistas.add(e); filas.push({ms:dateMs(e.date),amount:e.amount,e:e});
      });
    }
    return filas.sort(function(a,b){ return a.ms-b.ms; });
  };
  (s.fixed||[]).forEach(function(f){
    if(!f) return;
    // Lo que ya está en Recibos y no se sabe qué es no se pregunta: es un recibo.
    if(csTipoFijo(s,f)!=="sub") return;
    const l=porFijo.get(f.id)||[];
    items.push({key:"f:"+f.id,nombre:f.name,cat:f.category||(l[0]&&l[0].cat)||"suscripciones",fijo:f,series:l,filas:deFijo(f),
      per:f.freq==="semana"?"semana":f.freq==="anual"||f.freq==="año"?"anio":"mes",mkeys:l.map(function(x){ return x.mkey; }).concat(catKey(f.name))});
  });
  // Un recibo de la casa sale propuesto en Recibos (`rp4VistoEnBanco`) y aquí sobra. Lo que allí no se propone (lo
  // semanal, lo apuntado a mano, lo que se llama parecido a otro recibo) no saldría en ningún sitio: aquí, y se pregunta.
  const propone=function(x){
    return en.sobran.has(x)||x.per!=="semana"&&x.filas.slice(-3).every(function(r){ return esFilaDeBanco(r.e); })
      &&!(s.fixed||[]).some(function(f){ return f&&(recNameMatch(f.name,x.nombre)||recNameMatch(x.nombre,f.name)); });
  };
  series.forEach(function(x){
    if(en.enlace.has(x)||csDecididas(x,fuera).length) return;
    const tipo=csTipo(x.nombre,x.cat);
    const baja=csDecididas(x,Object.keys(bajas)).reduce(function(b,k){ return Math.max(b,bajas[k]); },-Infinity);
    // Una que ya dejó sigue entre las dejadas, que es donde se deshace, sea lo que sea.
    if(baja===-Infinity&&(tipo==="recibo"?propone(x):en.sobran.has(x)&&tipo!=="sub")) return;
    const recibo=en.duda.get(x), igual=recibo?{recibo:recibo}:x.duda?{serie:x.duda}:null;
    items.push({key:x.key,nombre:x.nombre,cat:x.cat,serie:x,filas:x.filas,per:x.per,cada:x.cada,mkeys:[x.mkey],ojo:tipo!=="sub",duda:igual,clave:csClave(x),
      baja:baja>-Infinity&&!(x.lastMs>baja), vuelve:baja>-Infinity&&x.lastMs>baja, viva:x.viva});
  });
  // Lo que va dentro de un recibo. Su pareja es la misma suscripción cobrada además por separado: el nombre
  // entero, que una palabra en común no basta para decir «la pagas dos veces».
  const GENERICO=/^(video|musica|series|deporte|nube|prensa|music|sport|esports|cloud|news|premsa|nuvol)$/;
  // La misma apuntada en dos móviles dentro de lo mismo es una: la última.
  const apuntadas=(s.subsDentro||[]).filter(Boolean), claves=new Map(); apuntadas.forEach(function(d){ claves.set(d,csDentro(apuntadas,d)); });
  const dentro=apuntadas.filter(function(d){ return claves.get(d)&&csUltima(s,function(o){ return claves.get(o)===claves.get(d); })===d; }).map(function(d){
    const n=catKey(d.nombre), nn=recNorm(d.nombre);
    const par=items.find(function(it){
      if(it.baja||(it.serie&&!it.viva)) return false;
      if(d.clave&&(it.key===d.clave||it.serie&&csEs(it.serie,d.clave))) return true;
      return it.mkeys.indexOf(n)>=0||!!nn&&!GENERICO.test(nn)&&(" "+recNorm(it.nombre)+" ").indexOf(" "+nn+" ")>=0;
    })||null;
    const x={key:"d:"+d.id,nombre:d.nombre,cat:d.category||"suscripciones",dentro:d,recibo:null,va:null,filas:[],par:par};
    if(par&&!d.distinta){ par.dos=x; x.dos=par; }
    return x;
  });
  /* DE QUÉ CUELGA CADA UNA. `va` es lo que la incluye (un recibo u otra suscripción) y `recibo` o `raiz`, el recibo de verdad del
     final de la cadena, que es quien pone el día. Si lo que la incluía se borró o se dejó, se vuelve a preguntar. */
  // El del móvil que solo se ve en el banco, sin apuntar en Recibos: también trae suscripciones, y su día es el del cobro.
  const lineas=series.filter(function(x){
    return x.viva&&x.per!=="semana"&&!en.enlace.has(x)&&!en.sobran.has(x)&&csTipo(x.nombre,x.cat)==="recibo"&&csLinea({name:x.nombre,category:x.cat})&&!csDecididas(x,fuera).length&&!csDecididas(x,Object.keys(bajas)).length;
  }).map(function(x){ return {key:x.key,nombre:x.nombre,cat:x.cat,serie:x,filas:x.filas,per:x.per,cada:x.cada}; });
  const deFijoId=function(f){ return items.find(function(it){ return it.fijo===f; })||f; };
  const cuelga=new Map(dentro.map(function(it){
    const d=it.dentro, v=csVa(d);
    if(!v){ const f=en.porId.get(d.recibo); return [it,f?deFijoId(f):null]; }
    if(v.indexOf("d:")===0){ const p=apuntadas.find(function(o){ return "d:"+o.id===v; }); return [it,p?dentro.find(function(o){ return claves.get(o.dentro)===claves.get(p); })||null:null]; }
    // Una del banco que luego pasó a Recibos sigue siendo ella.
    return [it,series.filter(function(x){ return csEs(x,v); }).reduce(function(r,x){
      return r||(en.enlace.has(x)?deFijoId(en.enlace.get(x)):items.concat(lineas).find(function(o){ return o.serie===x&&!o.baja&&x.viva; }))||null; },null)];
  }));
  // Lo que tiene por encima, de dentro afuera. Dos móviles sin red pueden cerrar un círculo: se corta en la que se repite.
  const arriba=function(it){ const l=[]; for(let p=cuelga.get(it);p&&l.indexOf(p)<0;p=cuelga.get(p)) l.push(p); return l; };
  dentro.forEach(function(it){
    const l=arriba(it), p=l[0], r=l[l.length-1];
    if(!p||l.indexOf(it)>=0) return;
    it.va={key:p.key||"f:"+p.id,nombre:p.nombre||p.name,cat:p.cat||p.category||"recibos"};
    if(!r.dentro){ it.recibo=r.key?r.fijo||null:r; it.raiz=r.key?r:null; }
  });
  // Solo se pregunta «¿es la misma?» si la otra también está a la vista.
  items.forEach(function(it){
    const v=it.duda&&it.duda.serie; if(!v) return;
    const o=items.find(function(o){ return o.serie===v&&!o.baja; });
    it.duda=o?{item:o}:null;
  });
  const deMes=function(it,ym){ return it.filas.filter(function(r){ return csFirme(r.e)&&csYmDe(diaMadrid(r.e.date))===ym; }); };
  const cobro=function(it,dia,imp,pag,mas){ return Object.assign({item:it,key:it.key,nombre:it.nombre,cat:it.cat,dia:dia,imp:imp,pag:pag,dentro:false,ojo:!!it.ojo,duda:!!it.duda,dos:!!it.dos},mas); };
  /* Un cobro que el banco apuntó del 1 al 4 cuando su día es a final de mes es el del mes de antes: el de
     este mes sigue pendiente. Solo si aquel mes no tuvo el suyo. */
  const cubre=function(it,ym,filas,dia){
    return filas.some(function(r){ return !(dia>=26&&recDay(r.e.date)<=4&&!deMes(it,ym-1).length); });
  };
  // Si un recibo está pagado lo dice Recibos (`fixedEstadoMes`, la misma regla y el mismo día que Plan), no que haya un cobro.
  const hasta=function(ym){ return ym===hoy.ym?hoy.d:ym<hoy.ym?csFin(ym):0; };
  const pagoDe=function(f,ym){
    const a=csAM(ym), st=fixedEstadoMes(s,f,a.y,a.m,hasta(ym));
    return st.paid?st:null;
  };
  // Con cuál de estos cobros se pagó: el que dice el motor o, si pagó con el apunte del extracto, su copia en Gastos.
  const filaDelPago=function(st,f,ym,filas){
    if(st.aMano) return null;
    const a=csAM(ym), con=reciboPagadoCon(st);
    return filas.find(function(r){ return r.e===st.expense||!!con&&fixedPaymentIdentity(expenseBankOf(r.e),r.e)===con; })
      ||filas.find(function(r){ const q=paymentEvidenceUI(s,a.y,a.m,hasta(ym)).byExpense.get(r.e.id); return !!q&&q.kind==="fixed"&&q.id===f.id; })||null;
  };
  const semanas=function(it,ym,imp){
    const out=[], ult=it.filas[it.filas.length-1]; if(!ult) return out;
    const b=diaMadrid(ult.e.date).split("-").map(Number), a=csAM(ym), fin=csFin(ym), base=Date.UTC(b[0],b[1]-1,b[2]);
    for(let d=1;d<=fin;d++){ const n=(Date.UTC(a.y,a.m-1,d)-base)/CS_DIA; if(n>0&&n%7===0) out.push(cobro(it,d,imp,false)); }
    return out;
  };
  const fijoEn=function(it,ym){
    const f=it.fijo, a=csAM(ym), filas=deMes(it,ym), num=function(v){ return Number(v)>0?Number(v):null; };
    const mio=num(occAmountIn(f,a.m,a.y)), compartido=mio!=null&&csCent(fixedBancoIn(f,a.m,a.y))!==csCent(mio);
    const out=filas.map(function(r){ return cobro(it,recDay(r.e.date),compartido?mio:r.amount,true,{fila:r.e}); });
    if(it.per==="semana"){
      if(ym<hoy.ym||fixedSinCobroIn(f,a.y,a.m)) return out;
      // Sin un cobro visto no se sabe qué día de la semana es: va en la lista, sin casilla y sin sumar.
      return it.filas.length?out.concat(semanas(it,ym,mio)):[cobro(it,null,null,false)];
    }
    const dia=dayIn(f,a.m,a.y);
    let toca=occursIn(f,a.m,a.y);
    /* Este mes manda Recibos (23/12/2026: 13,99 € cobrados con el recibo en 13,49 €; aquí salía pagado y en Plan, pendiente).
       El cobro que no paga el recibo se enseña aparte, sin sumar ni restar. */
    if(out.length&&ym>=hoy.ym&&toca&&mio!=null){
      const pago=pagoDe(f,ym), fila=pago&&filaDelPago(pago,f,ym,filas);
      out.forEach(function(c){ if(!fila||c.fila!==fila.e){ c.suelto=true; c.imp=c.fila.amount; } });
      if(fila||!pago&&fixedSinCobroIn(f,a.y,a.m)) return out;
      return out.concat(cobro(it,cleanDay(pago?pago.day:dia),pago&&!compartido&&pago.paidAmount>0?Number(pago.paidAmount):mio,!!pago));
    }
    if(out.length) return out;
    // Anual apuntado sin mes: el del último cobro que se conoce.
    if(!toca&&it.per==="anio"&&!chargeMonths(f).length&&it.filas.length) toca=(ym-csYmDe(String(it.filas[it.filas.length-1].e.date)))%12===0;
    if(!toca||fixedSinCobroIn(f,a.y,a.m)) return out;
    const st=pagoDe(f,ym);
    if(st) return [cobro(it,cleanDay(st.day),compartido||!(st.paidAmount>0)?mio:Number(st.paidAmount),true)];
    if(ym<hoy.ym) return out;
    const anual=it.per==="anio"&&!chargeMonths(f).length?num(f.amount):mio;
    return out.concat(cobro(it,cleanDay(dia),anual,false));
  };
  const serieEn=function(it,ym){
    const x=it.serie, filas=deMes(it,ym), out=filas.map(function(r){ return cobro(it,recDay(r.e.date),r.amount,true,{fila:r.e}); });
    const otro=out.length||x.per==="semana"?[]:x.restos.filter(function(r){ return csYmDe(String(r.e.date))===ym; });
    if(otro.length===1) return [cobro(it,recDay(otro[0].e.date),otro[0].amount,true,{fila:otro[0].e})];
    if(ym<hoy.ym||it.baja||!x.viva) return out;
    if(x.per==="semana") return out.concat(semanas(it,ym,x.ultimo));
    const dia=csDia(x.filas,csLento(x)), pasan=ym-csMes(x.filas);
    if(out.length&&cubre(it,ym,filas,dia)) return out;
    if(x.per==="anio"&&pasan%12!==0||x.per==="mes"&&x.cada>1&&pasan%x.cada!==0) return out;
    return out.concat(cobro(it,Math.min(dia,csFin(ym)),x.ultimo,false));
  };
  const dentroEn=function(it,ym,yaSale){
    if(it.dos&&yaSale.has(it.dos.key)) return [];
    const f=it.recibo, d=it.dentro, va=it.va, r=it.raiz, pone=function(dia,pag){ return cobro(it,dia,null,pag,{dentro:true,con:va.nombre,dos:false}); };
    if(!va) return ym===hoy.ym?[cobro(it,null,null,false,{dentro:true,sinRecibo:true,dos:false})]:[];
    // La que la incluye tampoco sabe su recibo: ya se pregunta por ella, y aquí no hay día.
    if(!f&&!r) return ym===hoy.ym?[pone(null,false)]:[];
    if(d.desde>0&&ym<d.desde) return [];
    if(r) return (r.fijo?fijoEn(r,ym):serieEn(r,ym)).filter(function(c){ return !c.suelto; }).slice(0,1).map(function(c){ return pone(c.dia,c.pag); });
    const a=csAM(ym);
    if(fixedSinCobroIn(f,a.y,a.m)) return [];
    const st=occursIn(f,a.m,a.y)&&pagoDe(f,ym);
    if(!occursIn(f,a.m,a.y)||ym<hoy.ym&&!st) return [];
    return [pone(cleanDay(st?st.day:dayIn(f,a.m,a.y)),!!st)];
  };
  const cache=new Map();
  const mes=function(ym){
    let r=cache.get(ym); if(r) return r;
    let cobros=[]; const sale=new Set();
    items.forEach(function(it){ (it.fijo?fijoEn(it,ym):serieEn(it,ym)).forEach(function(c){ sale.add(it.key); cobros.push(c); }); });
    dentro.forEach(function(it){ cobros=cobros.concat(dentroEn(it,ym,sale)); });
    cobros.sort(function(a,b){ return (a.dia||99)-(b.dia||99)||(b.imp||0)-(a.imp||0)||(a.nombre<b.nombre?-1:1); });
    // De un mes pasado se dice lo pagado; del actual y los que vienen, lo que queda por pagar.
    const pasado=ym<hoy.ym, cuentan=cobros.filter(function(c){ return !c.dentro&&(pasado||!c.pag); }), saben=cuentan.filter(function(c){ return c.imp!=null; });
    r={ym:ym,cobros:cobros,pasado:pasado,total:cuentan.length&&!saben.length?null:saben.reduce(function(t,c){ return t+csCent(c.imp); },0)/100};
    cache.set(ym,r); return r;
  };
  const todos=items.concat(dentro), fijos=(s.fixed||[]).filter(function(f){ return f&&f.id&&csTipoFijo(s,f)!=="sub"; });
  /* «¿Pepephone te incluye alguna?», una vez por recibo. La respuesta es una entrada con `preg`, que viaja a los demás aparatos y
     que una versión de antes guarda sin leerla. Con alguna ya apuntada dentro también está contestado. */
  // Contestado cuando solo se veía en el banco, vale al pasarlo a Recibos.
  const dicho=function(id,l){ return apuntadas.some(function(d){ return d.preg&&(d.preg===id||l.some(function(x){ return csEs(x,d.preg); })); }); };
  const vive=function(f){ for(let i=0;i<12;i++){ const a=csAM(hoy.ym+i); if(occursIn(f,a.m,a.y)&&!fixedPausedIn(f,a.y,a.m)) return true; } return false; };
  /* Preguntar dos veces por el mismo móvil sería peor que no preguntar. Un comercio que cobra dos importes es uno, el mayor; y un
     recibo de móvil sin ningún cobro reconocido («Móvil») será el que en el banco se llama «PEPEPHONE»: el de importe más cercano. */
  const uno=lineas.filter(function(o){ return !lineas.some(function(p){ return p!==o&&p.serie.mkey===o.serie.mkey&&(p.serie.ultimo-o.serie.ultimo||(p.key<o.key?1:-1))>0; }); });
  const suya=new Map(), cogidas=new Set(), pares=[];
  fijos.forEach(function(f){ if(csLinea(f)&&vive(f)&&!porFijo.has(f.id)&&!(en.filas.get(f.id)||[]).length) uno.forEach(function(o){ pares.push([Math.abs((fixedBancoIn(f,hoy.m,hoy.y)||Number(f.amount)||0)-o.serie.ultimo),f,o]); }); });
  pares.sort(function(a,b){ return a[0]-b[0]; }).forEach(function(p){ if(!suya.has(p[1].id)&&!cogidas.has(p[2])){ suya.set(p[1].id,p[2]); cogidas.add(p[2]); } });
  const deLinea=function(o){ return o?lineas.filter(function(p){ return p.serie.mkey===o.serie.mkey; }):[]; };
  const seriesDe=function(o){ return deLinea(o).map(function(p){ return p.serie; }); };
  const lleva=function(l){ return dentro.some(function(it){ return !!it.va&&l.indexOf(it.va.key)>=0; }); }, llave=function(o){ return o.key; };
  const sinDecir=fijos.filter(function(f){ return csLinea(f)&&!dicho(f.id,(porFijo.get(f.id)||[]).concat(seriesDe(suya.get(f.id)))); });
  const enBanco=uno.filter(function(o){ return !cogidas.has(o); }).map(function(o){ const c=csClave(o.serie); return {id:c,name:o.nombre,category:o.cat,key:o.key,de:o,pon:{va:{ref:c}}}; });
  const sinDecirBanco=enBanco.filter(function(f){ return !dicho(f.id,seriesDe(f.de)); });
  const preguntas=sinDecir.filter(function(f){
    return vive(f)&&!lleva(["f:"+f.id].concat(deLinea(suya.get(f.id)).map(llave)));
  }).concat(sinDecirBanco.filter(function(f){ return !lleva(deLinea(f.de).map(llave)); }));
  /* Dónde puede ir incluida `it` (null: una nueva): primero los recibos, con los de móvil delante, y luego las suscripciones. Ni ella,
     ni la misma cobrada aparte, ni lo que ya cuelga de ella: sería un círculo. `pon` es lo que se guarda. */
  const donde=function(it){
    const suyas=it?[it,it.dos].filter(Boolean):[], nom=function(a,b){ return a.nombre<b.nombre?-1:1; };
    return fijos.map(function(f){ return {key:"f:"+f.id,nombre:f.name,cat:f.category||"recibos",linea:csLinea(f),pon:{recibo:f.id}}; })
      .concat(enBanco.map(function(f){ return {key:f.key,nombre:f.name,cat:f.category,linea:true,preg:f.id,pon:f.pon}; }))
      .sort(function(a,b){ return b.linea-a.linea||nom(a,b); })
      .concat(todos.filter(function(o){
        // La que se paga dos veces sale una vez, por la que va en el recibo: es la que queda si deja la otra.
        if(suyas.indexOf(o)>=0||o.dos&&!o.dentro||o.baja||o.ojo||o.serie&&!o.viva||o.dentro&&!o.recibo&&!o.raiz) return false;
        return !arriba(o).some(function(p){ return suyas.indexOf(p)>=0; });
      }).map(function(o){
        const r=o.recibo&&o.recibo.id, va={ref:o.dentro?o.key:o.clave}; if(r) va.r=r;
        return {key:o.key,nombre:o.nombre,cat:o.cat,sub:true,pon:o.fijo?{recibo:o.fijo.id}:r?{recibo:r,va:va}:{va:va}};
      }).sort(nom));
  };
  return {hoy:hoy, mes:mes, items:todos, preguntas:preguntas, donde:donde,
    // Al apuntar o quitar a mano una en un recibo sin contestar, contestado queda.
    sinDecir:function(id){ return sinDecir.concat(sinDecirBanco).some(function(f){ return f.id===id; }); },
    item:function(k){ return todos.find(function(it){ return it.key===k; })||null; },
    // Las que piden una respuesta: lo cuenta el globito del icono.
    ojos:items.filter(function(it){ return !it.baja&&((it.ojo||it.vuelve||it.duda)&&it.viva||it.dos); }).length+dentro.filter(function(it){ return !it.va; }).length+preguntas.length};
}
