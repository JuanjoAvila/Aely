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
/* CALENDARIO DE SUSCRIPCIONES, la hoja que se pasa (23/12/2026). Va entre calendario-logica.js y calendario-subs.js en el mismo
   fichero publicado. Sin React a propósito: cada mes se pinta una vez en un lienzo y el vuelo solo mueve triángulos, así
   que pasar de mes no re-renderiza nada mientras la hoja está en el aire. */

/* La hoja que se enrolla, pintada de una vez en un solo lienzo (WebGL). Antes eran 28 tiras de DOM con 115
   animaciones: con la flecha iban solas, pero con el dedo había que mover las 115 en cada cuadro y saltaba. */
function calMotor(cv, o){
  const W=o.W, H=o.H, D=o.dpr, AR=o.arriba, AB=o.abajo, LA=o.lado, N=56;
  const gl=cv.getContext("webgl",{alpha:true,antialias:true,depth:true,premultipliedAlpha:true,powerPreference:"high-performance"});
  if(!gl) return null;
  const CW=W+LA*2, CH=H+AR+AB;
  cv.width=Math.round(CW*D); cv.height=Math.round(CH*D);
  cv.style.cssText="position:absolute;pointer-events:none;left:"+(-LA)+"px;top:"+(-AR)+"px;width:"+CW+"px;height:"+CH+"px";
  const INC=9*Math.PI/180, RADIO=30, SI=Math.sin(INC), CO=Math.cos(INC);
  const V=H/2*CO+W/2*SI, U=W/2*CO+H/2*SI, alto=2*V/N;
  const prog=function(vs,fs){
    const p=gl.createProgram();
    [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]].forEach(function(x){ const s=gl.createShader(x[0]); gl.shaderSource(s,x[1]); gl.compileShader(s); if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p,s); });
    gl.bindAttribLocation(p,0,"a"); gl.bindAttribLocation(p,1,"b"); gl.linkProgram(p); return p;
  };
  /* La misma perspectiva de la maqueta (1500 px, punto de fuga al 35 % del alto), en píxeles de la hoja. `a` = x,y,z;
     `b` = u,v de la textura y sombra. */
  const VS="attribute vec3 a;attribute vec3 b;varying vec3 v;uniform vec4 c;uniform vec2 f;void main(){float w=1.-a.z/1500.;vec2 p=f*w+(a.xy-f);"
    +"gl_Position=vec4((p.x+c.x*w)/c.z*2.-w,w-(p.y+c.y*w)/c.w*2.,-a.z/400.*w,w);v=b;}";
  const hojaP=prog(VS,"precision mediump float;varying vec3 v;uniform sampler2D s,r;uniform float dos;void main(){if(v.x<0.||v.x>1.||v.y<0.||v.y>1.)discard;vec4 q;if(!gl_FrontFacing||dos<.5)q=texture2D(s,v.xy);else{q=texture2D(r,v.xy);q.rgb*=v.z;}if(q.a<.02)discard;gl_FragColor=q;}");
  const velo=prog(VS,"precision mediump float;varying vec3 v;void main(){gl_FragColor=vec4(0.,0.,0.,v.z);}");
  const uni=function(p){ gl.useProgram(p); gl.uniform4f(gl.getUniformLocation(p,"c"),LA,AR,CW,CH); gl.uniform2f(gl.getUniformLocation(p,"f"),W/2,H*.35); };
  uni(velo); uni(hojaP);
  gl.uniform1i(gl.getUniformLocation(hojaP,"s"),0); gl.uniform1i(gl.getUniformLocation(hojaP,"r"),1); const uDos=gl.getUniformLocation(hojaP,"dos");
  const tex=function(){ const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]].forEach(function(p){ gl.texParameteri(gl.TEXTURE_2D,p[0],p[1]); }); return t; };
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  const sube=function(t,c){ gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,t); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c); };
  const tRev=tex(), tAni=tex(), meses=new Map();
  sube(tRev,o.reves); sube(tAni,o.anillas);
  // Lo que no cambia: el mes de debajo, los dos cantos del taco y las anillas. Un solo búfer; la hoja va en el suyo.
  const caja=function(x,y,w,h,z,s0,s1){ return [x,y,z,0,0,s0, x,y+h,z,0,1,s1, x+w,y,z,1,0,s0, x+w,y+h,z,1,1,s1]; };
  const fijo=[].concat(caja(0,0,W,H,0,1,1), caja(W*.0225,9,W*.955,H,-3,1,1), caja(W*.011,5,W*.978,H,-2,1,1), caja(0,-11,W,o.altoAnillas,3,1,1));
  const bF=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,bF); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(fijo),gl.STATIC_DRAW);
  const vert=new Float32Array((N+1)*12+48), bV=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,bV); gl.bufferData(gl.ARRAY_BUFFER,vert.byteLength,gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
  const usa=function(b){ gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0); gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12); };
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.clearColor(0,0,0,0);
  const lim=function(x){ return x<0?0:x>1?1:x; }, suave=function(x){ x=lim(x); return x*x*(3-2*x); };
  const luz=function(f){ return 1-.6*(1-Math.max(0,Math.cos(f-218*Math.PI/180))); };
  let limpio=true;
  /* p de 0 (hoja plana) a 1 (ya ha volado): la postura de la maqueta punto a punto, con más tramos y sin costuras. */
  const pinta=function(p, vuela, debajo){
    const tv=meses.get(vuela), td=meses.get(debajo); if(!tv||!td) return false;
    limpio=false;
    const pc=lim(p/.86), c=V+1-pc*(2*V+1), R=16+(RADIO-16)*suave(p/.4), e=lim((p-.72)/.28);
    const fondo=2*RADIO+26, dyO=-58*Math.sin(Math.PI*Math.min(1,e*1.02))*(1-e*e*.4)+130*Math.pow(e,6), dzO=-fondo*suave(e/.8), giro=INC*suave(e/.7);
    // Enrollada en diagonal es más ancha que el taco: al meterse detrás se estrecha, o los dos cabos se quedan asomando hasta que se posa.
    const ancho=1-(1-W/2/U)*suave((e-.62)/.27);
    // incl gira −INC y el vuelo gira +giro: juntos, un solo ángulo sobre el centro de la hoja.
    const an=giro-INC, ca=Math.cos(an), sa=Math.sin(an);
    let y=-V, z=.8, f=0, k=0;
    const punto=function(x,yy,zz,uv,vv,s){ x*=ancho; vert[k++]=W/2+x*ca-yy*sa; vert[k++]=H/2+dyO+x*sa+yy*ca; vert[k++]=zz+dzO; vert[k++]=uv; vert[k++]=vv; vert[k++]=s; };
    const fila=function(v0,s){ [-U,U].forEach(function(x){ punto(x,y,z,(x*CO+v0*SI+W/2)/W,(-x*SI+v0*CO+H/2)/H,s); }); };
    fila(-V,1);
    for(let i=0;i<N;i++){
      const v0=-V+i*alto, v1=v0+alto, s=Math.max(0,v1-Math.max(c,v0)), f0=f, r=Math.max(13,R-1.1*Math.max(0,f)); f+=s/r;
      const a=(f0+f)/2; y+=Math.cos(a)*alto; z+=Math.sin(a)*alto; fila(v1,luz(f));
    }
    const os=suave((V-c)/60)*(1-suave(e/.35)), sx=U-27;
    const banda=function(y0,h,zz,s0,s1){ [[-sx,y0,s0],[-sx,y0+h,s1],[sx,y0,s0],[sx,y0+h,s1]].forEach(function(q){ punto(q[0],q[1],zz,0,0,q[2]*os); }); };
    banda(c+4,96,.4,.62,0); banda(c-54,54,1.2,0,.42);
    gl.viewport(0,0,cv.width,cv.height); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.useProgram(hojaP); gl.uniform1f(uDos,0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,tRev);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,td);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); usa(bF);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    // Los cantos del taco solo tapan a la hoja que cae por detrás: el de verdad está debajo, en la página.
    gl.colorMask(false,false,false,false); gl.drawArrays(gl.TRIANGLE_STRIP,4,4); gl.drawArrays(gl.TRIANGLE_STRIP,8,4); gl.colorMask(true,true,true,true);
    usa(bV); gl.bufferSubData(gl.ARRAY_BUFFER,0,vert);
    const M=(N+1)*2;
    if(os>0){ gl.useProgram(velo); gl.depthMask(false); gl.drawArrays(gl.TRIANGLE_STRIP,M,4); gl.depthMask(true); gl.useProgram(hojaP); }
    gl.uniform1f(uDos,1); gl.bindTexture(gl.TEXTURE_2D,tv); gl.drawArrays(gl.TRIANGLE_STRIP,0,M);
    if(os>0){ gl.useProgram(velo); gl.depthMask(false); gl.drawArrays(gl.TRIANGLE_STRIP,M+4,4); gl.depthMask(true); gl.useProgram(hojaP); }
    // Las anillas, solo encima de lo que ya se ha pintado: fuera de ahí se ven las de la página.
    gl.uniform1f(uDos,0); gl.bindTexture(gl.TEXTURE_2D,tAni); gl.blendFuncSeparate(gl.DST_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE); usa(bF); gl.drawArrays(gl.TRIANGLE_STRIP,12,4);
    return true;
  };
  return {
    pinta:pinta,
    limpia:function(){ if(limpio) return; limpio=true; gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); },
    tiene:function(k){ return meses.has(k); },
    // Se guardan cinco meses; al pasar, se reaprovecha la textura del que queda más lejos.
    carga:function(k,c){
      if(meses.has(k)) return;
      let t=null; if(meses.size>=5){ let lejos=null; meses.forEach(function(_,m){ if(lejos==null||Math.abs(m-k)>Math.abs(lejos-k)) lejos=m; }); t=meses.get(lejos); meses.delete(lejos); }
      t=t||tex(); sube(t,c); meses.set(k,t);
    },
    quita:function(k){ const t=meses.get(k); if(t){ gl.deleteTexture(t); meses.delete(k); } },
    olvida:function(){ meses.forEach(function(t){ gl.deleteTexture(t); }); meses.clear(); },
    suelta:function(){ const x=gl.getExtension("WEBGL_lose_context"); if(x) x.loseContext(); }
  };
}

/* `o`: {cal,quieta,anillas,hueco,ardilla,aro} los nodos; {ancho(),zoom(),cobros(k),pinta(c),hoy,min,max} lo que pregunta; y
   {linea(k),fuera(),posada(k),elige(d)} lo que avisa. Los meses van numerados como en el modelo (año*12 + mes-1). */
function calHoja(o){
  const H=342, CAB=34, SEM=68, TOP=82, ALTO=248, LADO=10, DUR=480, FRENA=560, ANI=30;
  let W=0, DPR=1, css={}, motor=null, visto_=false, muerta=false;
  const hojas=new Map(), firmas=new Map();
  const lim=function(x){ return x<0?0:x>1?1:x; };
  const suave=function(x){ x=lim(x); return x*x*(3-2*x); };
  const avance=function(t){ return .3*t+.7*suave(t); };
  const reloj=function(p){ let a=0, b=1; for(let i=0;i<22;i++){ const c=(a+b)/2; if(avance(c)<p) a=c; else b=c; } return (a+b)/2; };
  const plano=function(){ return !motor||mcReduced(); };

  /* ---- La hoja del mes ---- */
  const lunes=function(k){ const a=csAM(k); return (new Date(a.y,a.m-1,1).getDay()+6)%7; };
  const filas=function(k){ return Math.max(5,Math.ceil((lunes(k)+csFin(k))/7)); };
  const centro=function(k,d){ const i=lunes(k)+d-1, h=ALTO/filas(k), w=(W-LADO*2)/7; return {x:LADO+w*(i%7+.5), y:TOP+h*(Math.floor(i/7)+.5), w:w, h:h}; };
  const caja=function(g,x,y,w,h,r){ g.beginPath(); if(g.roundRect) g.roundRect(x,y,w,h,r); else { g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r); g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath(); } };
  const agujeros=function(){ const n=Math.round((W-48)/27), l=[]; for(let i=0;i<=n;i++) l.push(24+i*(W-48)/n); return l; };
  const agujerea=function(g){ agujeros().forEach(function(x){ g.beginPath(); g.arc(x,11,3.6,0,7); g.fillStyle=css.bg; g.fill(); }); };
  const firma=function(k){ return JSON.stringify(o.cobros(k).map(function(q){ return [q.dia,q.nombre,q.cat,q.pag,q.dentro,ojoDe(q),o.pinta(q).marca]; })); };
  // Las que piden respuesta llevan un punto. Las de dentro no preguntan nada en su casilla.
  const ojoDe=function(q){ return !q.dentro&&!!(q.ojo||q.duda||q.dos||q.item.vuelve); };
  // Los logos, en vector: nítidos a cualquier tamaño y sin esperar a que cargue ninguna imagen.
  const trazos=new Map();
  const trazo=function(id){
    let x=trazos.get(id); if(x) return x;
    const T=window.mcMarcaTrazo(id); x={w:T[0],h:T[1],p:[]}; for(let i=2;i<T.length;i+=2) x.p.push(["#"+T[i],new Path2D(T[i+1])]);
    trazos.set(id,x); return x;
  };
  function hoja(k){
    let c=hojas.get(k); if(c) return c;
    c=document.createElement("canvas"); c.width=Math.round(W*DPR); c.height=Math.round(H*DPR);
    const g=c.getContext("2d"), a=csAM(k), w=(W-LADO*2)/7, hoyD=o.hoy.d, esMes=k===o.hoy.ym, L=" Manrope,sans-serif"; let i;
    g.scale(c.width/W,c.height/H);
    caja(g,.5,.5,W-1,H-1,20); const pap=g.createLinearGradient(0,0,0,H); pap.addColorStop(0,css["surface-2"]); pap.addColorStop(1,css.surface);
    g.fillStyle=pap; g.fill(); g.strokeStyle=css.line; g.lineWidth=1; g.stroke(); agujerea(g);
    g.textBaseline="middle"; g.textAlign="left";
    let nom=monthLong(a.m-1); nom=nom.charAt(0).toUpperCase()+nom.slice(1);
    // «Septiembre 2026» no cabía antes de las flechas con 320 de ancho y letra Enorme: encoge lo justo.
    g.font="700 18px"+L; let an=g.measureText(nom).width; g.font="500 18px"+L; const tam=Math.min(1,(W-100)/(an+6+g.measureText(a.y).width)); an*=tam;
    g.font="700 "+18*tam+"px"+L; g.fillStyle=css.text; g.fillText(nom,18,CAB+7);
    g.font="500 "+18*tam+"px"+L; g.fillStyle=css.muted; g.fillText(a.y,18+an+6*tam,CAB+7);
    g.strokeStyle=css.text; g.lineWidth=2.2; g.lineCap=g.lineJoin="round";
    [[W-70,1,k>o.min],[W-28,-1,k<o.max]].forEach(function(f){ g.globalAlpha=f[2]?1:.28; g.beginPath(); g.moveTo(f[0]+3*f[1],CAB+.5); g.lineTo(f[0]-3*f[1],CAB+6.5); g.lineTo(f[0]+3*f[1],CAB+12.5); g.stroke(); });
    g.globalAlpha=1; g.textAlign="center"; g.font="700 11.5px"+L; g.fillStyle=css["muted-2"];
    const letras=calLetras(); for(i=0;i<7;i++) g.fillText(letras[i],LADO+w*(i+.5),SEM+2);
    /* Un día con icono y número al lado mide 43. Con letra Enorme en un móvil de 360 la casilla se queda en 33 y cada día tapaba al
       siguiente (23/12/2026): ahí el número va debajo del icono y todo cabe en su casilla. */
    const justa=w<43, medio=w/2-.5;
    const fin=csFin(k), pri=lunes(k), ant=csFin(k-1), tot=filas(k)*7, porDia={};
    o.cobros(k).forEach(function(q){ if(q.dia) (porDia[q.dia]=porDia[q.dia]||[]).push(q); });
    for(i=0;i<tot;i++){
      const d=i-pri+1, p=centro(k,d), qs=porDia[d];
      if(d<1||d>fin){ g.font="600 15px"+L; g.fillStyle=css.muted; g.globalAlpha=.32; g.fillText(d<1?ant+d:d-fin,p.x,p.y+1); g.globalAlpha=1; continue; }
      const hoy=esMes&&d===hoyD;
      if(!qs){
        if(hoy){ g.beginPath(); g.arc(p.x,p.y,Math.min(15,medio),0,7); g.fillStyle=css.mint; g.fill(); }
        g.font=(hoy?800:600)+" 15px"+L; g.fillStyle=hoy?css["on-mint"]:esMes&&d<hoyD?css["muted-2"]:css.text; g.fillText(d,p.x,p.y+1); continue;
      }
      // Pagado si lo están todos los de ese día; delante, los que faltan.
      qs.sort(function(x,y){ return (x.pag-y.pag)||(x.dentro-y.dentro); });
      const pag=qs.every(function(q){ return q.pag; }), rev=qs.some(ojoDe), n=Math.min(qs.length,2), cy=p.y-(justa?6.5:1), halo=justa?1.5:2;
      // Dos el mismo día: en diagonal, para que del de detrás se vea lo bastante como para saber qué logo es.
      const r=!justa?(n>1?11.5:17):n>1?Math.min(9,medio*.6):Math.min(12,medio-2.5), dx=n<2?0:justa?medio-r-halo:8, dy=n<2?0:justa?2:2.5;
      for(let j=n-1;j>=0;j--){
        const cx=p.x+(j?dx:-dx), y=cy+(j?-dy:dy), q=qs[j], s=o.pinta(q);
        const cuadro=function(m){ caja(g,cx-m,y-m,2*m,2*m,m*.55); }, m=q.dentro?r-3:r;
        cuadro(r+(n>1&&!j?halo:0)); g.fillStyle=css.surface; g.fill();
        g.globalAlpha=q.pag?.7:1;
        if(q.dentro){ cuadro(r-.8); g.strokeStyle=css.muted; g.lineWidth=1.5; g.lineCap="butt"; g.setLineDash([3.4,3]); g.stroke(); g.setLineDash([]); g.lineCap="round"; }
        const T=s.marca&&trazo(s.marca); cuadro(m);
        if(T){
          const e=m*1.42/Math.max(T.w,T.h);
          g.fillStyle="#fff"; g.fill(); g.strokeStyle="rgba(20,40,30,.14)"; g.lineWidth=.6; g.stroke();
          g.save(); g.translate(cx-T.w*e/2,y-T.h*e/2); g.scale(e,e); T.p.forEach(function(x){ g.fillStyle=x[0]; g.fill(x[1]); }); g.restore();
        }
        else if(s.ini){ g.fillStyle=css["surface-2"]; g.fill(); g.strokeStyle=css.line; g.lineWidth=1; g.stroke(); g.font="800 "+m*.78+"px"+L; g.fillStyle=css.muted; g.fillText(s.ini,cx,y+.5); }
        else { g.fillStyle=s.color+(q.pag?"22":"38"); g.fill(); g.font=m*1.16+"px 'Segoe UI Emoji','Noto Color Emoji','Apple Color Emoji',sans-serif"; g.fillStyle="#fff"; g.fillText(s.icon,cx,y+1.5); }
        g.globalAlpha=1;
      }
      if(hoy){ const m=Math.min(r+dx+3,medio-(justa?1:0)), v=r+dy+3; caja(g,p.x-m,cy-v,2*m,2*v,v*.55); g.strokeStyle=css.mint; g.lineWidth=2; g.stroke(); }
      if(rev){ const ox=p.x-(justa?8:12), oy=cy-(justa?8:11); g.beginPath(); g.arc(ox,oy,justa?5.5:6.5,0,7); g.fillStyle=css.surface; g.fill(); g.beginPath(); g.arc(ox,oy,justa?4:4.5,0,7); g.fillStyle=css.tan; g.fill(); }
      // El número baja a la esquina (o debajo, si la casilla es justa); pagado, con su visto en menta.
      g.font="700 "+(justa?11.5:10.5)+"px"+L; const tw=g.measureText(d).width, cw=tw+(pag?17:8), qx=justa?p.x:Math.min(p.x+19-cw/2+3,W-3-cw/2), qy=justa?p.y+13.5:cy+12.5;
      if(!justa){ caja(g,qx-cw/2,qy-7,cw,14,7); g.fillStyle=css.surface; g.fill(); }
      g.fillStyle=pag?css.muted:css.text; g.fillText(d,qx+(pag?4.5:0),qy+.5);
      if(pag){ const vx=qx-tw/2-1.5, e=.95; g.strokeStyle=css["mint-hi"]; g.lineWidth=1.7; g.beginPath(); g.moveTo(vx-3.2*e,qy+.2*e); g.lineTo(vx-.9*e,qy+2.6*e); g.lineTo(vx+3.4*e,qy-2.6*e); g.stroke(); }
    }
    hojas.set(k,c); firmas.set(k,firma(k));
    if(hojas.size>5){ let lejos=null; hojas.forEach(function(_,m){ if(lejos==null||Math.abs(m-k)>Math.abs(lejos-k)) lejos=m; }); hojas.delete(lejos); firmas.delete(lejos); }
    return c;
  }
  function pinta(k){ const g=o.quieta.getContext("2d"); g.clearRect(0,0,g.canvas.width,g.canvas.height); g.drawImage(hoja(k),0,0); }

  /* El dorso de la hoja: la noche de la ardilla, del verde al lila. Copos solo si toca invierno; si no, estrellas. */
  function reves(){
    const c=document.createElement("canvas"), g=c.getContext("2d"), h=document.documentElement.dataset; let a=7, i;
    const az=function(){ return (a=a*16807%2147483647)/2147483647; };
    const tono={dark:["#1C6B45","#248A57","#2FA97A","#5FD08A"],light:["#1C7F4A","#2A9A7E","#3E80C8","#7FB5E8"],blue:["#2A5C94","#3E80C8","#4FA5B8","#5FD08A"]}[h.theme]||["#6C4BC9","#5B6FD6","#2FA79A","#2BC98A"];
    c.width=W*2; c.height=H*2; g.scale(2,2);
    const l=g.createLinearGradient(0,H,W,H*.15); [0,.42,.75,1].forEach(function(x,j){ l.addColorStop(x,tono[j]); });
    caja(g,.5,.5,W-1,H-1,20); g.save(); g.clip(); g.fillStyle=l; g.fillRect(0,0,W,H);
    g.strokeStyle="#fff"; g.fillStyle="#fff"; g.lineCap="round";
    for(i=0;i<46;i++){ g.globalAlpha=.25+az()*.4; g.beginPath(); g.arc(az()*W,az()*H,.7+az()*1.1,0,7); g.fill(); }
    if(h.season==="navidad"||h.season==="invierno") for(i=0;i<15;i++){
      g.save(); g.translate(W*((i%5)+.2+az()*.6)/5,H*(Math.floor(i/5)+.2+az()*.6)/3); g.rotate(az()); g.globalAlpha=.55; g.lineWidth=1.2; const r=5+az()*5;
      for(let j=0;j<6;j++){ g.rotate(Math.PI/3); g.beginPath(); g.moveTo(0,0); g.lineTo(0,r); g.moveTo(-r*.28,r*.85); g.lineTo(0,r*.58); g.lineTo(r*.28,r*.85); g.stroke(); }
      g.restore();
    }
    g.restore(); g.globalAlpha=1; g.strokeStyle="rgba(255,255,255,.3)"; g.lineWidth=1.4; g.stroke(); agujerea(g);
    return c;
  }
  function pintaAnillas(){
    const c=o.anillas, m=document.documentElement.dataset.theme==="cyber"?["#E9E2FF","#9C8BD0","#4A3A7A"]:["#F4F6F5","#A3ADA8","#56605B"];
    c.width=Math.round(W*DPR); c.height=Math.round(ANI*DPR); c.style.width=W+"px"; c.style.height=ANI+"px";
    const g=c.getContext("2d"); g.scale(c.width/W,DPR); g.lineCap="round";
    agujeros().forEach(function(x){ [-1.9,1.9].forEach(function(d){
      const l=g.createLinearGradient(0,2,0,24); l.addColorStop(0,m[0]); l.addColorStop(.45,m[1]); l.addColorStop(1,m[2]);
      g.strokeStyle=l; g.lineWidth=2; g.beginPath(); g.moveTo(x+d,21); g.lineTo(x+d,5.5); g.arc(x+d+1.2,5.5,1.2,Math.PI,0); g.stroke();
    }); });
  }
  function desmonta(){ if(motor){ motor.suelta(); motor=null; } o.hueco.textContent=""; }
  // Un lienzo con el contexto perdido no se recupera: siempre uno nuevo.
  function monta(){
    desmonta(); if(muerta||!W||mcReduced()) return;
    const c=document.createElement("canvas"); o.hueco.appendChild(c);
    try{ motor=calMotor(c,{W:W,H:H,dpr:Math.min(DPR,3),arriba:110,abajo:60,lado:18,reves:reves(),anillas:o.anillas,altoAnillas:ANI}); }catch(e){ motor=null; }
    if(!motor){ o.hueco.textContent=""; return; }
    const mio=motor;
    c.addEventListener("webglcontextlost",function(e){ e.preventDefault(); if(motor!==mio) return; motor=null; if(pos.seg!=null) aterriza(meta); o.hueco.textContent=""; });
  }

  /* ---- Un solo número manda: `pos`, en meses ----
     3,4 = la hoja del mes 3 enrollada un 40 % sobre la del 4. Adelante, atrás, dedo y toques seguidos son lo mismo: llevar
     `pos` hasta `meta`. */
  const pos={k:o.hoy.ym,seg:null,v:0};
  let meta=pos.k, dia=null, x0=0, cuadro=0, antesT=0, sucio=false, ocio=0, tras=0, vuelve=0, debe=false, muelle=null, vistas=[], puesta=pos.k;
  // Un solo reloj por cuadro para la flecha, el dedo y varios toques seguidos.
  function late(ts){
    cuadro=0; if(pos.seg==null||!motor) return;
    if(muelle){
      const m=muelle; m.t+=antesT?Math.min(50,ts-antesT):8; antesT=ts;
      const s=lim(m.t/FRENA), f=m.w?(m.d+(m.v+m.w*m.d)*m.t)*Math.exp(-m.w*m.t):m.d*(1-s)*(1-s)*(1-s)*(1+2.65*s+1.7*s*s);
      if(Math.abs(f)*W*.92*DPR<1){ aterriza(meta); return sigue(); }
      x0=reloj(lim(meta+f-pos.seg)); sucio=true;
    }
    else if(pos.v){ const d=antesT?Math.min(50,ts-antesT):8; antesT=ts; x0=lim(x0+pos.v*d/DUR); sucio=true; if(pos.v>0?x0>=1:x0<=0) return llega(); }
    if(sucio){ sucio=false; vistas=vistas.slice(-2).concat([[ts,pos.seg+avance(x0)]]); motor.pinta(avance(x0),pos.seg,pos.seg+1); }
    if(pos.v||muelle) cuadro=requestAnimationFrame(late);
  }
  function mueve(x,v){ muelle=null; pos.v=v; x0=x; sucio=true; if(!cuadro){ antesT=0; cuadro=requestAnimationFrame(late); } }
  /* Al soltar, la hoja sigue a la velocidad que llevaba y frena hasta posarse. A ritmo fijo pasaba de 22 a 8 px por cuadro de
     golpe, o se daba la vuelta de uno al siguiente, y llegaba a 8 puntos por cuadro para pararse en seco (28/12/2026). Posición y
     velocidad salen de lo pintado, que es lo que se ve. La misma cuenta que el carrusel: cuanto más deprisa venga, antes se
     posa; y si iba al revés, no se aleja más de unos 20 px. */
  function suelto(ts){
    if(pos.seg==null) return; const a=vistas[0], b=vistas[vistas.length-1], px=W*.92, hay=b&&b[1]>=pos.seg&&b[1]<=pos.seg+1;
    const d=(hay?b[1]:pos.seg+avance(x0))-meta, v=hay&&b[0]>a[0]&&ts-b[0]<60?(b[1]-a[1])/(b[0]-a[0]):0;
    mueve(x0,0); muelle={d:d,v:v,t:0,w:Math.min(.06,Math.max(.015,v*d<0?-3*v/d:Math.abs(v)*px/54))};
  }
  function lista(k){ if(!motor.tiene(k)) motor.carga(k,hoja(k)); }
  function abre(seg,x){
    if(pos.seg!==seg){ lista(seg); lista(seg+1); pos.seg=seg; clearTimeout(vuelve); o.ardilla.classList.add("agachada"); }
    mueve(x,0);
  }
  function posa(k){
    clearTimeout(vuelve); vuelve=setTimeout(function(){ if(pos.seg==null) o.ardilla.classList.remove("agachada"); },90);
    pos.k=k; pos.seg=null; pos.v=0; muelle=null; vistas=[]; pinta(k); o.cal.dataset.mes=k;
    requestAnimationFrame(function(){ if(pos.seg==null&&motor) motor.limpia(); });
  }
  /* La hoja la mueve el hilo principal: lo de React nunca cae en pleno vuelo, que es donde se notaba el tirón. Con la flecha la
     cifra cambia justo antes de arrancar; con el dedo, en cuanto se posa. Cifra, texto y lista, cada uno en su cuadro: juntos se
     comían tres seguidos. */
  let dicha=null;
  function di(k){ dicha=k; o.linea(k,1); }
  function aterriza(k){ posa(k); clearTimeout(tras); tras=setTimeout(function(){
    const otra=debe||dicha!==k, lista=function(){ tras=setTimeout(function(){ tras=0; if(dia==null){ puesta=k; o.posada(k); } },40); };
    if(debe) refresca(); if(!otra) return lista();
    o.linea(k,2); tras=setTimeout(function(){ di(k); lista(); },20);
  },0); }
  const ritmo=function(){ const f=Math.abs(meta-(pos.seg==null?pos.k:pos.seg+x0)); return f>2.2?3.2:f>1.05?2.4:1; };
  /* La última hoja frena hasta posarse: a este ritmo llegaba a 2 px por fotograma y se paraba en seco (29/12/2026). Sale igual
     de deprisa y lo último va cada vez a menos. Si ya iba en el aire y se vuelve atrás, da la vuelta como al soltarla con el dedo. */
  function sigue(){
    if(pos.seg==null){ if(meta===pos.k) return prepara(); if(meta>pos.k) abre(pos.k,0); else abre(pos.k-1,1); }
    if(meta<pos.seg||meta>pos.seg+1) return mueve(x0,(meta>pos.seg?1:-1)*ritmo());
    if(x0>0&&x0<1) return suelto(performance.now());
    mueve(x0,0); muelle={d:pos.seg+x0-meta,t:0};
  }
  function llega(){ const k=pos.v>0?pos.seg+1:pos.seg; if(meta===k) aterriza(k); else posa(k); sigue(); }
  // Lo que puede hacer falta en el siguiente toque se deja hecho en reposo, de uno en uno.
  function prepara(ya){
    clearTimeout(ocio);
    ocio=setTimeout(function(){
      if(!motor||pos.seg!=null||dedo||!visto_) return;
      const q=[pos.k,pos.k+1,pos.k-1].find(function(k){ return k>=o.min&&k<=o.max&&!motor.tiene(k); });
      if(q!=null){ lista(q); prepara(true); }
    },ya?16:160);
  }
  function elige(d){
    dia=d;
    if(d==null) o.aro.style.opacity=0;
    else { const p=centro(meta,d), a=Math.min(48,p.w+2); o.aro.style.width=a+"px"; o.aro.style.marginLeft=1-a/2+"px"; o.aro.style.borderRadius=Math.min(16,a/3.5)+"px"; o.aro.style.transform="translate("+p.x+"px,"+(p.y-1)+"px)"; o.aro.style.opacity=1; }
  }
  function ve(k,conDedo){
    k=Math.max(o.min,Math.min(o.max,k)); if(k===meta&&pos.seg==null) return;
    // Un mes es como una sección: vibra igual, uno por hoja, y no si la del dedo vuelve a su sitio.
    if(k!==meta) mcTickHaptic();
    meta=k; clearTimeout(tras); tras=0; if(dia!=null) elige(null);
    if(!motor&&W) monta();
    if(plano()){ clearTimeout(vuelve); posa(k); dicha=k; o.linea(k); puesta=k; o.posada(k); if(o.quieta.animate) o.quieta.animate([{opacity:.25},{opacity:1}],{duration:180}); return; }
    // Con otra hoja aún en el aire (varios toques seguidos), la cifra espera a la última.
    if(!conDedo){ if(pos.seg==null) di(k); puesta=null; o.fuera(); }
    sigue();
  }

  /* ---- Dedo ---- */
  let dedo=null, comeClic=false;
  const baja=function(e){ if(e.button||dedo||e.isPrimary===false) return; comeClic=false; dedo={id:e.pointerId,x:e.clientX,y:e.clientY,on:false,r:[]}; };
  const arrastra=function(e){
    if(!dedo||e.pointerId!==dedo.id) return;
    let dx=e.clientX-dedo.x; const dy=e.clientY-dedo.y;
    if(!dedo.on){
      if(Math.abs(dx)<8&&Math.abs(dy)<8) return;
      if(Math.abs(dy)>Math.abs(dx)&&e.pointerType!=="mouse"){ dedo=null; return; }
      dedo.on=comeClic=true; dedo.x=e.clientX; dx=0; clearTimeout(ocio); dedo.z=o.zoom();
      try{ o.cal.setPointerCapture(e.pointerId); }catch(_){}
      if(!motor&&W) monta();
      dedo.plano=plano(); dedo.p0=pos.seg==null?pos.k:pos.seg+avance(x0); dedo.base=Math.round(dedo.p0);
      if(!dedo.plano&&pos.seg!=null) mueve(x0,0);
      if(dia!=null){ dedo.quita=true; elige(null); o.elige(null); }
    }
    dedo.r.push([e.timeStamp,e.clientX]); if(dedo.r.length>6) dedo.r.shift();
    dx/=dedo.z;
    if(dedo.plano||!motor){ dedo.p=dedo.p0-dx/W; return; }
    const p=Math.max(o.min,dedo.base-1,Math.min(o.max,dedo.base+1,dedo.p0-dx/(W*.92))); dedo.p=p;
    if(p===pos.k&&pos.seg==null) return;
    let seg=Math.min(Math.floor(p),dedo.base,o.max-1); if(p===seg&&pos.seg===seg-1) seg--;
    abre(seg,reloj(lim(p-seg)));
  };
  const suelta=function(e){
    if(!dedo||e.pointerId!==dedo.id) return; const q=dedo; dedo=null; if(!q.on) return;
    const a=q.r[0], b=q.r[q.r.length-1], v=a&&b&&b[0]>a[0]&&e.timeStamp-b[0]<90?(b[1]-a[1])/(b[0]-a[0]):0, p=q.p==null?q.p0:q.p;
    let m=e.type==="pointercancel"?q.base:Math.abs(v)>.35?(v<0?Math.floor(p)+1:Math.ceil(p)-1):Math.abs(p-q.base)>.3?(p>q.base?q.base+1:q.base-1):q.base;
    m=Math.max(q.base-1,Math.min(q.base+1,m));
    if(m!==meta) ve(m,true); else if(!plano()) sigue();
    suelto(e.timeStamp);
    // Si la hoja no ha llegado a moverse no hay nada que posar, y la lista se quedaba en el día que el dedo acaba de quitar.
    if(q.quita&&pos.seg==null&&!tras) o.posada(meta);
  };
  // Con la hoja ya en el dedo, si este se tuerce hacia abajo no es además el tirón de sección.
  const suyo=function(e){ if(dedo&&dedo.on) e.stopPropagation(); };
  o.cal.addEventListener("touchmove",suyo,{passive:true});
  o.cal.addEventListener("pointerdown",baja); addEventListener("pointermove",arrastra); addEventListener("pointerup",suelta); addEventListener("pointercancel",suelta);

  /* ---- Medidas, tema y datos nuevos ---- */
  // Devuelve si algo ha cambiado: abrir una hoja o deslizar de pestaña también toca las clases de <html>, y repintarlo todo ahí sería un tirón.
  function lee(){ const antes=JSON.stringify(css), c=getComputedStyle(document.documentElement); ["bg","surface","surface-2","line","text","muted","muted-2","mint","mint-hi","on-mint","tan"].forEach(function(n){ css[n]=c.getPropertyValue("--"+n).trim(); }); return antes!==JSON.stringify(css); }
  function rehaz(){
    if(!W) return; clearTimeout(ocio); hojas.clear(); firmas.clear(); debe=false; const volaba=pos.seg!=null;
    pintaAnillas(); if(volaba) aterriza(meta); else posa(meta); if(dia!=null) elige(dia);
    if(motor){ monta(); prepara(); }
  }
  function mide(){
    const w=Math.min(o.ancho(),520), d=Math.max(1,(window.devicePixelRatio||1)*o.zoom()); if(!(w>0)||(w===W&&d===DPR)) return false;
    W=w; DPR=d; o.quieta.width=Math.round(W*DPR); o.quieta.height=Math.round(H*DPR);
    [o.quieta,o.cal].forEach(function(e){ e.style.width=W+"px"; e.style.height=H+"px"; });
    rehaz(); return true;
  }
  // Datos nuevos: solo se repintan las hojas que cambian. En pleno vuelo, al posarse.
  function refresca(){
    if(!W) return; if(pos.seg!=null||dedo&&dedo.on){ debe=true; return; } debe=false;
    let algo=false; hojas.forEach(function(_,k){ if(firmas.get(k)!==firma(k)){ hojas.delete(k); firmas.delete(k); if(motor) motor.quita(k); algo=algo||k===pos.k; } });
    if(algo) pinta(pos.k); prepara();
  }
  /* Deslizar de pestaña pone y quita `scroll-host-swipe` en <html>, que aquí no cambia ni colores ni medidas: leerlos en ese
     momento recalculaba los estilos de la página entera dentro del toque (30 ms con la CPU x6, 23/12/2026). */
  const facha=function(){ const e=document.documentElement; return [e.dataset.theme,e.dataset.season,e.className.replace("scroll-host-swipe","").trim()].join("|"); };
  let vestida=facha();
  const ojo=new MutationObserver(function(){ const f=facha(); if(f===vestida) return; vestida=f; const otro=lee(); if(!mide()&&otro) rehaz(); });
  ojo.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme","data-season","class"]});
  lee();
  return {
    ve:ve, mide:mide, elige:elige, refresca:refresca, centro:centro,
    paso:function(n){ ve(meta+n); },
    comido:function(e){ if(comeClic&&e.detail){ comeClic=false; return true; } return false; },
    mes:function(){ return meta; },
    // Hasta que la lista está puesta, los días que hay debajo son los del mes anterior. Si la hoja solo vuelve a su sitio son los
    // suyos, y se pueden tocar mientras se posa.
    volando:function(){ return (pos.seg!=null||!!tras)&&(debe||puesta!==meta||pos.seg!=null&&!muelle); },
    // A la vista se monta el motor en reposo; lejos, se devuelve su memoria de vídeo.
    aLaVista:function(si){
      visto_=si; clearTimeout(ocio);
      if(si) ocio=setTimeout(function(){ if(!motor&&W) monta(); prepara(); },220);
      else ocio=setTimeout(function(){ if(pos.seg==null) desmonta(); },20000);
    },
    fuentes:function(){ if(W&&pos.seg==null) rehaz(); },
    fin:function(){
      muerta=true; desmonta(); ojo.disconnect(); [ocio,tras,vuelve].forEach(clearTimeout); cancelAnimationFrame(cuadro); hojas.clear();
      o.cal.removeEventListener("touchmove",suyo); o.cal.removeEventListener("pointerdown",baja); removeEventListener("pointermove",arrastra); removeEventListener("pointerup",suelta); removeEventListener("pointercancel",suelta);
    }
  };
}
// Lunes a domingo en su idioma, con una letra.
function calLetras(){
  const f=calLetras.f=calLetras.f||{}, l=loc();
  return f[l]||(f[l]=[0,1,2,3,4,5,6].map(function(i){ return new Date(2023,0,2+i,12).toLocaleDateString(l,{weekday:"narrow"}).replace(/\./g,"").toUpperCase(); }));
}
/* CALENDARIO DE SUSCRIPCIONES, la pantalla (Gastos › Suscripciones, 23/12/2026). Las cuentas, en calendario-logica.js; la hoja
   que se pasa, en calendario-hoja.js. Los tres salen en public/calendario-subs.js, que se pide en reposo y va en la caché
   sin red. React pinta los botones de los días, la lista y las fichas, y solo con la hoja quieta. */
(function(){
  var estilo=document.createElement("style");
  estilo.textContent=
    '.cs{position:relative;}'+
    '.cs-cal{position:relative;margin:38px auto 0;touch-action:pan-y;perspective:1500px;perspective-origin:50% 35%;z-index:2;}'+
    '.cs-escena{position:absolute;inset:0;transform-style:preserve-3d;}'+
    '.cs-taco{position:absolute;inset:0;border-radius:20px;background:var(--surface-2);border:1px solid var(--line);transform:translate3d(0,9px,-3px) scaleX(.955);opacity:.45;}'+
    '.cs-taco+.cs-taco{transform:translate3d(0,5px,-2px) scaleX(.978);opacity:.75;}'+
    '.cs-quieta{position:absolute;left:0;top:0;transform:translateZ(0);}'+
    '.cs-anillas{position:absolute;left:0;top:-11px;transform:translateZ(3px);pointer-events:none;}'+
    '.cs-toques{position:absolute;inset:0;}'+
    '.cs-toques button{position:absolute;padding:0;border:0;background:none;color:inherit;border-radius:14px;cursor:pointer;-webkit-tap-highlight-color:transparent;}'+
    '.cs-flecha::before{content:"";position:absolute;inset:5px;border-radius:50%;background:var(--text);opacity:0;transition:opacity .2s;}'+
    '.cs-flecha:active:not(:disabled)::before{opacity:.14;}'+
    '.cs-toques .cs-flecha:disabled{cursor:default;}'+
    '.cs-aro{position:absolute;left:0;top:0;width:48px;height:46px;margin:-22px 0 0 -23px;box-sizing:border-box;border-radius:16px;border:2px solid var(--text);opacity:0;pointer-events:none;transition:opacity .16s;}'+
    // La ardilla asoma por detrás del calendario y se agacha cuando le pasa la hoja por encima.
    '.cs-ardilla{position:absolute;right:20px;top:-66px;width:98px;height:98px;pointer-events:none;transition:transform .42s cubic-bezier(.3,1.35,.5,1);will-change:transform;}'+
    // En la tableta la sección hace su propio scroll y le cortaba la cabeza: ahí el sitio lo pone el calendario.
    'html.mc-ancho .cs-cal{margin-top:66px;}'+
    '.cs-ardilla.agachada{transform:translateY(74px);transition:transform .12s ease-in;}'+
    // El fondo de la cabecera termina antes de su última línea para no cortarle la cabeza; encogida la tapa como siempre.
    '[data-secc="subs"] .gx-head:not(.compact)::before{bottom:28px;}'+
    '.cs-ardilla .ard{position:absolute;inset:0;display:block;}'+
    '.cs-lista{position:relative;display:flow-root;margin-top:30px;transition:opacity .13s linear,transform .13s linear;}'+
    '.cs-lista.fuera{opacity:0;transform:translateY(5px);}'+
    '.cs-tit{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 12px;margin:-10px 0 2px;padding:0 0 0 4px;}.cs-tit h2{font-size:15px;font-weight:800;margin:0;}'+
    '.cs-nueva{min-height:44px;margin-left:auto;padding:0 4px;border:0;background:none;display:flex;align-items:center;gap:6px;color:var(--mint-hi);font:700 14px Manrope,sans-serif;text-align:left;cursor:pointer;}.cs-nueva svg{flex:none;}'+
    '.cs-solo{display:flex;justify-content:center;margin-top:8px;}.cs-solo .cs-nueva{margin:0;}'+
    '.cs-fila{width:100%;box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;gap:2px 14px;padding:12px 16px;margin-bottom:6px;background:var(--surface);border:1px solid var(--line-soft);border-radius:20px;color:inherit;font:inherit;text-align:left;cursor:pointer;}'+
    /* El importe va al lado mientras la palabra más larga del nombre quepa entera; si no, baja él. Lo decide la letra pintada y no
       un ancho fijo: en Linux «Subscription» ocupa un pelo más y a 412 con Enorme se partía en la ficha (23/12/2026). */
    '.cs-tx{flex:1 1 min-content;min-width:0;max-width:calc(100% - 58px);display:flex;flex-direction:column;}.cs-cab .cs-tx{max-width:calc(100% - 66px);}'+
    // El nombre baja de renglón entre palabras y lo que no cabe acaba en «…»: nunca «Crunchyr/oll». Entero, en su ficha.
    '.cs-nm{font-size:16px;font-weight:600;line-height:1.35;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;text-overflow:ellipsis;}'+
    '.cs-me{font-size:13px;line-height:1.5;color:var(--muted);}'+
    '.cs-rev{color:var(--tan);font-weight:700;}'+
    '.cs-am{flex:none;margin-left:auto;display:flex;flex-direction:column;align-items:flex-end;}'+
    ".cs-am b{font:600 19px/1.35 'Fraunces',Georgia,serif;white-space:nowrap;}"+
    '.cs-va{display:grid;place-items:center;flex:none;border:1.5px dashed var(--muted);}.cs-pag>.ico-de,.cs-pag>.cs-va{opacity:.62;}.cs-pag .cs-nm,.cs-pag b{color:var(--muted);}'+
    /* Con letra Enorme en un móvil de 360 el importe dejaba al nombre 74 px (23/12/2026). Como en Recibos: el nombre ocupa todo el
       ancho y el importe baja. */
    '.cs-estrecho .cs-tx{max-width:none;}.cs-estrecho .cs-am{margin-left:0;}.cs-estrecho .cs-fila{display:grid;grid-template-columns:auto minmax(0,1fr);gap:14px 12px;padding:12px;}.cs-estrecho .cs-fila>.ico-de,.cs-estrecho .cs-fila>.cs-va{grid-row:1/3;}'+
    '.cs-estrecho .cs-fila .cs-am{flex-direction:row-reverse;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:0 8px;}.cs-estrecho .cs-fila .cs-am>*{white-space:nowrap;}'+
    '.cs-estrecho .cs-cab{display:grid;grid-template-columns:auto minmax(0,1fr);row-gap:14px;}.cs-estrecho .cs-cab .cs-am{grid-column:2;align-items:flex-start;margin-top:-8px;}'+
    '.cs-ok{color:var(--mint-hi);font-weight:700;}'+
    ".cs-vacio{display:flex;flex-direction:column;align-items:center;gap:16px;padding:84px 20px;text-align:center;font:500 26px/1.2 'Fraunces',Georgia,serif;}"+
    '.cs-vacio div{width:76px;height:76px;border-radius:38px;display:grid;place-items:center;background:color-mix(in srgb,var(--mint) 14%,transparent);color:var(--mint-hi);}'+
    '.cs-ficha{display:flex;flex-direction:column;gap:14px;}'+
    '.cs-ficha h1{margin:0;font-size:20px;font-weight:700;line-height:1.35;outline:0;overflow-wrap:break-word;}'+
    '.cs-cab{display:flex;flex-wrap:wrap;align-items:center;gap:2px 14px;}.cs-cab .cs-am b{font-size:24px;}'+
    '.cs-hist{background:var(--bg);border-radius:16px;padding:4px 0;}.cs-hist div{display:flex;justify-content:space-between;padding:10px 14px;font-size:15px;}.cs-hist b{font-weight:600;white-space:nowrap;padding-left:8px;}'+
    '.cs-lleva{display:flex;flex-direction:column;gap:10px;}.cs-lleva>.cs-me{padding-left:4px;}.cs-lleva.una{flex-direction:row;align-items:center;justify-content:space-between;}'+
    '.cs-pills{display:flex;flex-wrap:wrap;gap:8px;}'+
    '.cs-pill{min-height:44px;padding:0 15px 0 9px;border-radius:22px;border:1px solid var(--line);background:var(--surface);color:inherit;display:flex;align-items:center;gap:8px;font:600 15px Manrope,sans-serif;text-align:left;cursor:pointer;}'+
    '.cs-pill.otra{padding-left:12px;border-style:dashed;border-color:var(--muted-2);background:none;}'+
    '.cs-pill.si{border-color:var(--mint);background:color-mix(in srgb,var(--mint) 14%,var(--surface));}'+
    '.cs-mas{width:44px;height:44px;padding:0;border-radius:22px;display:grid;place-items:center;border:1.5px dashed var(--muted-2);background:none;color:inherit;cursor:pointer;}'+
    '.cs-pill,.cs-mas,.cs-que button{transition:transform .16s var(--ease);}.cs-pill:active,.cs-mas:active,.cs-que button:active{transform:scale(.95);}'+
    '.cs-dos{display:flex;flex-direction:column;padding:11px 16px;border-radius:16px;background:color-mix(in srgb,var(--tan) 11%,var(--bg-2));}.cs-dos .cs-rev{font-size:15px;line-height:1.35;}'+
    '.cs-que{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;}.cs-que.par{grid-template-columns:1fr 1fr;}'+
    '.cs-que button{min-height:92px;padding:4px;border-radius:18px;border:1px solid var(--line);background:var(--surface);color:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;font:700 14px/1.35 Manrope,sans-serif;cursor:pointer;}'+
    '.cs-que.par button{min-height:50px;}'+
    '.cs-que i{font-style:normal;font-size:22px;line-height:1.4;}.cs-que .cs-me{font-size:12px;font-weight:500;}'+
    // Tres tarjetas en fila no caben con la letra Enorme en un móvil de 320 (la tercera se salía): una debajo de otra.
    '.cs-estrecho .cs-que:not(.par){grid-template-columns:1fr;}.cs-estrecho .cs-que:not(.par) button{min-height:54px;padding:6px 14px;flex-direction:row;justify-content:flex-start;gap:10px;text-align:left;}.cs-estrecho .cs-que:not(.par) .cs-me{margin-left:auto;text-align:right;}'+
    '.cs-btn{min-height:44px;width:100%;border:0;border-radius:16px;background:none;color:var(--muted);font:600 14px Manrope,sans-serif;cursor:pointer;}'+
    '.cs-btn:disabled{opacity:.45;cursor:default;}'+
    '.cs-btn.p{min-height:50px;background:var(--mint);color:var(--on-mint);font-weight:700;font-size:16px;}'+
    '.cs-clave{display:flex;align-items:center;gap:14px;font-size:16px;font-weight:600;padding:4px 0;}.cs-clave i{width:32px;height:32px;box-sizing:border-box;border-radius:9px;display:grid;place-items:center;font-style:normal;font-weight:800;}'+
    '.cs-snack{position:fixed;left:50%;bottom:calc(80px + var(--safe-bottom));z-index:205;max-width:calc(100% - 24px);box-sizing:border-box;display:flex;align-items:center;gap:6px;padding:0 6px 0 18px;border-radius:24px;background:var(--text);color:var(--bg);font-size:14px;font-weight:600;transform:translate(-50%,0);animation:cs-sube .28s var(--ease);}'+
    '.cs-snack span{min-width:0;padding:8px 12px 8px 0;}'+
    // El verde fijo se lee sobre el blanco de los temas oscuros; en el claro el aviso es oscuro y va en menta clara.
    '.cs-snack button{flex:none;min-height:46px;padding:0 12px;border:0;background:none;font:800 14px Manrope,sans-serif;color:#0B6B45;cursor:pointer;}'+
    'html[data-theme="light"] .cs-snack button{color:#7FE0B0;}'+
    '@keyframes cs-sube{from{opacity:0;transform:translate(-50%,16px);}}'+
    '.cs-estado{position:relative;display:inline-block;height:19px;vertical-align:top;}.cs-estado span{display:inline-block;white-space:nowrap;}'+
    '.cs-estado .sale{position:absolute;left:0;top:0;}'+
    // La cifra rueda más despacio que en Movimientos, y cada casilla un poco después que la de su derecha.
    '[data-secc="subs"] .gx-dig-tira{transition:transform .62s cubic-bezier(.3,.9,.3,1);}'+
    '.gx-num.cs-rueda .gx-dig{transition:none;}'+
    '[data-secc="subs"] .gx-num-ent .gx-dig .gx-dig-tira{transition-delay:.105s;}'+
    '[data-secc="subs"] .gx-num-ent .gx-dig:nth-last-child(2) .gx-dig-tira{transition-delay:.07s;}'+
    '[data-secc="subs"] .gx-num-ent .gx-dig:nth-last-child(1) .gx-dig-tira{transition-delay:.035s;}'+
    '@media (prefers-reduced-motion:reduce){.cs *,.cs-snack,[data-secc="subs"] .gx-dig-tira{transition:none!important;animation:none!important;}}'+
    'html.reduce-motion :is(.cs *,.cs-snack,[data-secc="subs"] .gx-dig-tira){transition:none!important;animation:none!important;}';
  document.head.appendChild(estilo);

  var h=React.createElement, DIA=864e5;
  // Lo que suele venir dentro de un recibo, por su nombre. Las cinco últimas, tras «Más».
  var CONOCIDAS=["Prime Video","Netflix","HBO Max","Disney+","SkyShowtime","Apple TV","DAZN","Movistar Plus+","Spotify","YouTube Premium","Filmin"], DE_ENTRADA=6;
  // Escrita a mano («netflix», «NETFLIX ») es la de la lista, con su nombre bien puesto.
  function nombreDe(x){ x=String(x||"").replace(/\s+/g," ").trim().slice(0,40); return CONOCIDAS.find(function(n){ return recNorm(n)===recNorm(x); })||x; }
  // Cada `toLocaleDateString` monta su formateador, y aquí va uno por fila y por día: se guardan. El día va en UTC de principio a
  // fin, para que un cambio de huso con la app abierta no lo mueva.
  var formatos=new Map();
  function fecha(ym,d,op){
    var a=csAM(ym), k=loc()+JSON.stringify(op), f=formatos.get(k); if(!f) formatos.set(k,f=new Intl.DateTimeFormat(loc(),Object.assign({timeZone:"UTC"},op)));
    return f.format(new Date(Date.UTC(a.y,a.m-1,d))).replace(",","");
  }
  function alta(x){ return x.charAt(0).toUpperCase()+x.slice(1); }
  function mesNom(ym){ return monthLong(csAM(ym).m-1); }
  // Lo que ya viene dentro de otro recibo va con su aro a rayas y el cuadro más pequeño dentro.
  function icono(nombre,cat,z,va){
    var i=h(IconoDe,{nombre:nombre,cat:cat,size:va?z-9:z});
    return va?h("span",{className:"cs-va",style:{width:z,height:z,borderRadius:z*0.275}},i):i;
  }
  function euros(n){ return n==null?"—":eur(n); }
  function cuando(q,ym,hoy){
    if(q.pag||!q.dia) return ""; var a=csAM(ym), n=Math.round((Date.UTC(a.y,a.m-1,q.dia)-Date.UTC(hoy.y,hoy.m-1,hoy.d))/DIA);
    return n===0?t("pr6_hoy"):n===1?t("pr6_manana"):n>1&&n<=31?tf("pr6_en_dias",{n:n}):"";
  }
  function pide(it){ return !!(it.ojo||it.duda||it.dos||it.vuelve)&&!it.dentro; }
  function frec(it){
    if(it.fijo){ var f=it.fijo.freq; return t({semana:"gv5_sub_cadasem",bimestral:"gb_freq_2m",trimestral:"gb_freq_3m",semestral:"gb_freq_6m",anual:"gb_freq_y","año":"gb_freq_y"}[f]||"gb_freq_m"); }
    return t(it.per==="semana"?"gv5_sub_cadasem":it.per==="anio"?"gb_freq_y":it.cada===2?"gb_freq_2m":"gb_freq_m");
  }
  function cruz(n){ return h("svg",{width:20,height:20,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:n,strokeLinecap:"round","aria-hidden":true},h("path",{d:"M12 5v14M5 12h14"})); }

  /* Al pasar de mes, cada casilla de la cifra se desliza a su sitio con `transform`. En Movimientos anima el ancho, y eso recoloca
     la página en cada cuadro: aquí era un tirón de la hoja que vuela justo debajo. */
  var luego=null;
  function recoloca(cambia){
    var num=document.querySelector('[data-secc="subs"] .gx-num'), x0=new Map();
    if(!num||mcReduced()||!num.animate) return cambia();
    var cada=function(fn){ num.querySelectorAll(".gx-dig,.gx-sep").forEach(fn); };
    cada(function(e){ x0.set(e,e.getBoundingClientRect().left); if(e.csVa){ e.csVa.cancel(); e.csVa=null; } });
    num.classList.add("cs-rueda"); luego=[]; try{ ReactDOM.flushSync(cambia); }finally{ var fin=luego; luego=null; }
    var z=gxZoom(), va=[];
    cada(function(e){ if(x0.has(e)){ var d=(x0.get(e)-e.getBoundingClientRect().left)/z; if(Math.abs(d)>.5) va.push([e,d]); } });
    fin.forEach(function(fn){ fn(); });
    va.forEach(function(v){ v[0].csVa=v[0].animate([{transform:"translateX("+v[1]+"px)"},{transform:"none"}],{duration:200,easing:"cubic-bezier(.22,.61,.36,1)"}); });
  }

  /* El texto de debajo de la cifra se funde con el que entra y la «i» se desliza hasta su sitio nuevo. */
  function Estado(p){
    var ref=React.useRef(null), antes=React.useRef(null);
    React.useLayoutEffect(function(){
      var e=ref.current, viejo=antes.current, nuevo=e.lastElementChild; antes.current={txt:p.txt,w:nuevo.offsetWidth};
      if(!viejo||viejo.txt===p.txt||mcReduced()||!nuevo.animate) return undefined;
      var s=document.createElement("span"), dx=viejo.w-antes.current.w; s.className="sale"; s.textContent=viejo.txt; s.setAttribute("aria-hidden","true");
      var anima=function(){
        var op={duration:300,easing:"cubic-bezier(.22,.61,.36,1)"}; e.insertBefore(s,nuevo);
        nuevo.animate([{opacity:0,transform:"translateY(7px)"},{opacity:1,transform:"none"}],op);
        s.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(-7px)"}],Object.assign({fill:"forwards"},op));
        var i=e.closest(".gx-status"); i=i&&i.querySelector(".gx-info");
        if(i&&dx) i.animate([{transform:"translateX("+dx+"px)"},{transform:"none"}],op);
      };
      // Escribir después de que `recoloca` haya medido: si no, la página se recoloca dos veces en el mismo cuadro.
      if(luego) luego.push(anima); else anima();
      var id=setTimeout(function(){ s.remove(); },320);
      return function(){ clearTimeout(id); s.remove(); };
    },[p.txt]);
    return h("span",{className:"cs-estado",ref:ref},h("span",null,p.txt));
  }

  function Ardilla(){
    var osc=document.documentElement.dataset.theme==="light"?"-oscura":"";
    return h("span",{className:"ard"},h("span",{className:"ard-salto"},
      h("span",{className:"ard-hueco"},h("span",{className:"ard-cola"},h("span",{className:"ard-mece"},h("img",{alt:"",decoding:"async",src:"ardilla-cola"+osc+".webp"})))),
      h("img",{className:"ard-cuerpo",alt:"",decoding:"async",src:"ardilla-cuerpo"+osc+".webp"}),
      h("i",{className:"ard-ojo"+(osc?" ard-osc":"")}),h("i",{className:"ard-comp"})));
  }

  function Fila(p){
    var q=p.q, rev=!q.pag&&pide(q.item), f=q.dia?fecha(p.ym,q.dia,{weekday:"long",day:"numeric"}):"—";
    return h("button",{type:"button",className:"cs-fila"+(q.pag?" cs-pag":""),"data-key":q.key,"data-testid":"sub-fila",onClick:function(){ p.abre(q.item); }},
      icono(q.nombre,q.cat,p.estrecho?36:44,q.dentro),
      h("span",{className:"cs-tx"},h("span",{className:"cs-nm"},q.nombre),
        h("span",{className:"cs-me"},q.sinRecibo?h("span",{className:"cs-rev"},t("cs_sinrecibo")):q.dentro?tf("cs_vacon",{x:q.con})
          :!rev?f:q.dos?h("span",{className:"cs-rev"},t("cs_dos")):h(React.Fragment,null,h("span",{className:"cs-rev"},t("cs_revisar"))," · "+f))),
      h("span",{className:"cs-am"},q.dentro?q.con?h(IconoDe,{nombre:q.con,cat:q.item.va.cat,size:26}):h("span",{"aria-hidden":true},"—"):h("b",null,euros(q.imp)),
        h("span",{className:"cs-me"+(q.pag&&!q.suelto?" cs-ok":"")},q.suelto?t("cs_aparte"):q.pag?"✓ "+t("cs_pagada"):cuando(q,p.ym,p.hoy))));
  }

  function Pregunta(p){
    var f=p.f;
    return h("button",{type:"button",className:"cs-fila","data-testid":"sub-pregunta",onClick:p.abre},
      h(IconoDe,{nombre:f.name,cat:f.category||"telefonia",size:p.estrecho?36:44}),
      h("span",{className:"cs-tx"},h("span",{className:"cs-nm"},tf("cs_inc_q",{x:f.name})),
        h("span",{className:"cs-me"},h("span",{className:"cs-rev"},t("cs_revisar"))," · Prime Video, Netflix…")));
  }

  /* La hoja de abajo: la ficha de una, elegir cuál viene en un recibo y qué significa cada marca. `f` es una FOTO: tras decidir,
     la suscripción cambia o se va, y la hoja se cierra enseñando la de antes. Lo que lleva «incluida» se elige marcando varias. */
  function Hoja(p){
    var open=!!p.f, swipe=useSheetSwipe(open,p.onClose); useBackClose(open,swipe.close);
    var tit=React.useRef(null), id=React.useId(), f=p.f;
    React.useEffect(function(){ if(open&&tit.current) tit.current.focus({preventScroll:true}); },[open,f&&f.modo]);
    if(!open) return null;
    var hace=function(fn){ return function(){ if(p.pulsada()) return; if(fn()!==false) swipe.close(); }; };
    var cab=function(x){ return h("h1",{id:id,ref:tit,tabIndex:-1},x); };
    var cuerpo;
    if(f.modo==="info") cuerpo=[cab(t("cs_titulo")),h("div",{key:"l"},[
        [h("i",{style:{borderRadius:16,background:"var(--mint)",color:"var(--on-mint)"}},p.m.hoy.d),t("cs_l_hoy")],[h("i",{style:{color:"var(--mint-hi)"}},"✓"),t("cs_l_pag")],
        [h("i",null,h("b",{style:{width:10,height:10,borderRadius:5,background:"var(--tan)"}})),t("cs_revisar")],[h("i",{style:{border:"1.5px dashed var(--muted)"}}),t("cs_l_dentro")]
      ].map(function(x,i){ return h("div",{key:i,className:"cs-clave"},x[0],x[1]); }))];
    var pill=function(k,x,si,fn,cls){ return h("button",{key:k,type:"button",className:"cs-pill"+(si?" si":"")+(cls||""),"aria-pressed":si==null?undefined:si,onClick:fn},h(IconoDe,{nombre:x.nombre,cat:x.cat,size:26}),x.nombre); };
    // Recibos y suscripciones, cada grupo en su sitio.
    var sitios=function(es,fn){ return [false,true].map(function(sub){
      var l=f.donde.filter(function(o){ return !!o.sub===sub; });
      return l.length>0&&h("div",{key:sub?"s":"r",className:"cs-pills","data-sitios":sub?"subs":"recibos"},l.map(function(o){ return pill(o.key,o,es===o.key,hace(function(){ mcTickHaptic(); return fn(o,es===o.key); })); }));
    }); };
    if(f.modo==="nueva"){
      var sel=f.sel, propias=f.propias, l=CONOCIDAS.slice(0,f.mas?CONOCIDAS.length:DE_ENTRADA).concat(propias), rx=f.recibo;
      var otraMas=f.mas?t("rp5_otra"):t("cs_mas");
      cuerpo=[cab(rx?tf("cs_inc_q",{x:rx.name}):t("cs_cual")),
        // Al abrirse más opciones crece solo su caja (Acomoda). Deslizar la hoja entera hacía bajar 187 px y volver a lo de
        // debajo, que no se tenía que mover (26/12/2026).
        h(Acomoda,{key:"p"},h("div",{className:"cs-pills"},l.map(function(n){ return pill(n,{nombre:n,cat:"suscripciones"},sel.indexOf(n)>=0,function(){ mcTickHaptic(); p.elige(n); }); }).concat(
          h("button",{key:"+",type:"button",className:"cs-pill otra","data-sub-accion":f.mas?"otra-nombre":"mas",onClick:f.mas?p.escribe:p.masNombres},cruz(2.4),otraMas)))),
        h(Pliega,{key:"l",hueco:14},!rx&&sel.length>0&&h("div",{className:"cs-lleva"},h("span",{className:"cs-me"},t("cs_dentro")),sitios(null,function(o){ return p.acciones.incluye(sel,o); }))),
        // Vibra lo que en Recibos: añadir y «Sí, es este». Abrir, decir que no, dar de baja y Deshacer, tampoco allí.
        rx&&h("button",{key:"g",type:"button",className:"cs-btn p",disabled:!sel.length,"data-sub-accion":"guardar",onClick:hace(function(){ mcTickHaptic(); return p.acciones.incluye(sel,{nombre:rx.name,preg:rx.id,pon:rx.pon||{recibo:rx.id}}); })},t("save")),
        rx&&h("button",{key:"n",type:"button",className:"cs-btn","data-sub-accion":"ninguna",onClick:hace(function(){ return p.acciones.ninguna(rx); })},t("cs_ninguna"))];
    }
    else if(f.modo!=="info"){
      var it=f.it, q=f.q, dentro=!!it.dentro, rec=dentro?it.va:it.dos?it.dos.va:null, dos=!!it.dos&&!dentro, act=p.acciones;
      var dia=dentro&&it.recibo?dayIn(it.recibo):q&&q.dia, meta=dentro?(rec?tf("cs_vacon",{x:rec.nombre}):t("cs_sinrecibo")):frec(it);
      if(dia&&it.per!=="semana") meta+=" · "+tf("cs_dia",{d:dia});
      var otra=it.duda&&(it.duda.recibo||it.duda.item), otraNom=otra&&(otra.name||otra.nombre);
      var boton=function(k,txt,fn,cls){ return h("button",{key:k,type:"button",className:"cs-btn"+(cls||""),"data-sub-accion":k,onClick:hace(fn)},txt); };
      cuerpo=[
        h("div",{key:"c",className:"cs-cab"},icono(it.nombre,it.cat,52,dentro),
          h("div",{className:"cs-tx"},cab(it.nombre),h("span",{className:"cs-me"},meta)),
          !dentro&&h("span",{className:"cs-am"},h("b",null,euros(f.imp)))),
        it.vuelve&&h("div",{key:"v",className:"cs-dos"},h("span",{className:"cs-rev"},t("gv5_sub_vuelve"))),
        dos&&h("div",{key:"d",className:"cs-dos"},h("span",{className:"cs-rev"},t("cs_dos")),rec&&h("span",{className:"cs-me"},tf("cs_yava",{x:rec.nombre}))),
        otra&&h("div",{key:"m",className:"cs-lleva"},h("span",{className:"cs-me"},tf("cs_misma",{x:otraNom})),h("div",{className:"cs-que par"},
          h("button",{type:"button","data-sub-accion":"misma",onClick:hace(function(){ mcTickHaptic(); return act.misma(it,true); })},t("cs_misma_si")),
          h("button",{type:"button","data-sub-accion":"otra",onClick:hace(function(){ return act.misma(it,false); })},t("cs_misma_no")))),
        !it.ojo&&(f.donde.length>0||rec)&&h(Acomoda,{key:"l"},h("div",{className:"cs-lleva"+(rec||f.abre?"":" una")},h("span",{className:"cs-me"},t("cs_dentro")),
          f.abre?sitios(rec&&rec.key,function(o,era){ return act.dentro(it,o,era); })
          :h("div",{className:"cs-pills"},rec?pill(rec.key,rec,true,p.abreDonde)
            :h("button",{type:"button",className:"cs-mas","aria-label":t("cs_elige"),onClick:p.abreDonde},cruz(2.6))))),
        it.filas.length>0&&h("div",{key:"h",className:"cs-hist"},it.filas.slice(-3).reverse().map(function(r,i){
          return h("div",{key:i},h("span",null,new Date(r.ms).toLocaleDateString(loc(),{day:"numeric",month:"short",year:"numeric"})),h("b",null,eur(r.amount))); })),
        it.ojo&&h("div",{key:"q",className:"cs-lleva"},h("span",{className:"cs-me"},t("cs_que")),h("div",{className:"cs-que"},
          [["sub","🔁",t("cs_q_sub"),t("cs_q_sub_d")],["recibos","🧾",t("cs_q_rec"),t("cs_q_rec_d")],["no","🛍️",t("cs_q_no"),t("cs_q_no_d")]].map(function(x){
            return h("button",{key:x[0],type:"button","data-sub-accion":x[0],onClick:hace(function(){ return x[0]==="no"?act.suelto(it):act.recibo(it,x[0]==="sub"?"sub":"recibo"); })},
              h("i",{"aria-hidden":true},x[1]),x[2],h("span",{className:"cs-me"},x[3])); }))),
        !dentro&&dos&&boton("baja",t("gv5_sub_baja"),function(){ return act.baja(it); }," p"),
        !dentro&&dos&&boton("distintas",t("cs_distintas"),function(){ return act.distintas(it); }),
        !dentro&&!it.ojo&&!dos&&boton("recibos",t("cs_esrecibo"),function(){ return act.recibo(it,"recibo"); }),
        !dentro&&!dos&&boton("baja",t("gv5_sub_baja"),function(){ return act.baja(it); }),
        dentro&&boton("nombre",t("cs_nombre"),function(){ act.nombre(it); })
      ];
    }
    return ReactDOM.createPortal(h("div",{className:"v4-sheet-back"+(p.estrecho?" cs-estrecho":""),onClick:swipe.close},
      h("div",Object.assign({className:"v4-sheet cs-ficha","data-sheet":f.modo==="info"?"sub-info":f.modo==="nueva"?"sub-nueva":"sub-ficha",role:"dialog","aria-modal":"true","aria-labelledby":id,ref:swipe.sheetRef,
        style:{maxHeight:"calc(90dvh / var(--zoom,1))"},onClick:function(e){ e.stopPropagation(); }},swipe.sheetTouch),
        h("div",{className:"v4-sheet-handle"}),h.apply(null,[React.Fragment,null].concat(cuerpo)))),document.body);
  }

  /* La página acaba donde acaba la lista. Reservar siempre 330 px dejaba media pantalla vacía con una sola suscripción
     (23/12/2026); sin reservar nada, al pasar a un mes con menos el navegador recolocaba la página de golpe. El alto de antes se
     aguanta solo mientras la página baja hasta su nuevo final, y con un dedo puesto espera: manda él. */
  function Suelo(lista,caja){
    var alto=0, raf=0, toca=false, y0=null, t0=0, tope=0;
    var suelta=function(){ cancelAnimationFrame(raf); raf=0; lista().style.minHeight=""; };
    var paso=function(ts){
      raf=requestAnimationFrame(paso); if(toca){ y0=null; return; }
      if(y0==null){ y0=caja.scrollTop; t0=ts; }
      if(y0<=tope+1) return suelta();
      var x=Math.min(1,(ts-t0)/Math.min(560,260+(y0-tope)*.6));
      caja.scrollTop=y0-(y0-tope)*x*x*(3-2*x); if(x===1) suelta();
    };
    // El fin del toque se escucha en lo tocado: si es una fila que se va con el cambio, a la página ya no le llega. Y hasta que
    // de ahí se vaya el último dedo: con dos, la escucha se gastaba con el primero y la página no bajaba nunca (24/12/2026).
    var tocan=[], fines=["touchend","touchcancel"];
    var fin=function(e){
      var o=e.currentTarget; if(e.target!==o||e.targetTouches.length) return;
      fines.forEach(function(k){ o.removeEventListener(k,fin); }); tocan=tocan.filter(function(x){ return x!==o; }); toca=tocan.length>0;
    };
    var pone=function(e){ var o=e.target; toca=true; if(tocan.indexOf(o)<0){ tocan.push(o); fines.forEach(function(k){ o.addEventListener(k,fin,{passive:true}); }); } };
    var rueda=function(){ y0=null; };
    caja.addEventListener("touchstart",pone,{passive:true}); caja.addEventListener("wheel",rueda,{passive:true});
    return {
      aguanta:function(){ var e=lista(); if(e&&alto&&!raf) e.style.minHeight=alto+"px"; },
      ajusta:function(){
        var e=lista(), u=e.lastElementChild;
        var hay=u.offsetTop+u.offsetHeight+(parseFloat(getComputedStyle(u).marginBottom)||0), sobra=e.offsetHeight-hay; alto=hay;
        tope=Math.max(0,caja.scrollHeight-sobra-caja.clientHeight); y0=null;
        if(sobra<1||mcReduced()||caja.scrollTop<=tope+1) suelta(); else if(!raf) raf=requestAnimationFrame(paso);
      },
      suelta:function(){ if(lista()) suelta(); },
      fin:function(){ cancelAnimationFrame(raf); caja.removeEventListener("touchstart",pone); caja.removeEventListener("wheel",rueda); }
    };
  }

  function Calendario(p){
    var m=p.m, state=p.state, set=p.set, activa=p.activa;
    var raiz=React.useRef(null), R=React.useRef({}).current, api=React.useRef(null), mRef=React.useRef(m), pRef=React.useRef(p);
    mRef.current=m; pRef.current=p;
    var v0=React.useState({k:m.hoy.ym,dia:null}), vista=v0[0], setVista=v0[1];     // lo que enseña la lista
    var d0=React.useState(null), dia=d0[0], setDia=d0[1];                             // el día marcado
    var w0=React.useState(0), ancho=w0[0], setAncho=w0[1];
    var f0=React.useState(null), ficha=f0[0], setFicha=f0[1];
    var s0=React.useState(null), snack=s0[0], setSnack=s0[1];
    var dicho=React.useRef(null), turno=React.useRef(0), hecho=React.useRef(0), mudo=React.useRef(false), trasQuitar=React.useRef(null);
    var logos=useMarcas(), vacia=!m.items.length, estrecho=ancho>0&&ancho<280;
    var min=React.useMemo(function(){ return m.items.reduce(function(a,it){ return it.filas.length?Math.min(a,csYmDe(String(it.filas[0].e.date))):a; },m.hoy.ym); },[m]), max=m.hoy.ym+12;
    var donde=React.useMemo(function(){ return m.donde(null); },[m]);

    // `rueda`: 1, pasando de mes; 2, lo mismo pero solo la cifra (el texto llega en la llamada siguiente).
    var linea=function(k,rueda){
      var r=mRef.current.mes(k), txt=tf(r.pasado?"cs_pagado":"cs_porpagar",{m:mesNom(k)}), di=pRef.current.lineaRef.current;
      if(!di) return;
      if(rueda===2&&dicho.current!=null) txt=dicho.current; dicho.current=txt;
      var cambia=function(){ di(mRef.current.items.length?{n:r.total,ym:null,pre:h(Estado,{txt:txt})}:{n:null,ym:null,pre:""}); };
      if(rueda) recoloca(cambia); else cambia();
    };
    var fuera=function(){ if(R.lista) R.lista.classList.add("fuera"); };
    var marca=function(d){
      setDia(d); var mio=++turno.current;
      if(mcReduced()) return setVista({k:api.current.mes(),dia:d});
      fuera(); setTimeout(function(){ if(mio===turno.current&&api.current) setVista({k:api.current.mes(),dia:d}); },140);
    };
    // La hoja se monta una vez; lo que cambia (datos, límites) lo lee por las refs.
    React.useLayoutEffect(function(){
      if(vacia) return undefined;
      var capa=raiz.current.parentElement, vivo=true, o={cal:R.cal,quieta:R.quieta,anillas:R.anillas,hueco:R.hueco,ardilla:R.ardilla,aro:R.aro,
        ancho:function(){ return capa.clientWidth; }, zoom:gxZoom, cobros:function(k){ return mRef.current.mes(k).cobros; }, pinta:function(q){ return iconoDe(q.nombre,q.cat); }, hoy:m.hoy, min:min, max:max,
        linea:linea, fuera:fuera, elige:setDia, posada:function(k){ turno.current++; setDia(null); setVista({k:k,dia:null}); }};
      // En tableta se desliza la sección; en el móvil, la página.
      R.suelo=Suelo(function(){ return R.lista; },raiz.current.closest(document.documentElement.classList.contains("mc-ancho")?".gx-secc":".page"));
      var a=api.current=calHoja(o); R.o=o; a.mide(); setAncho(capa.clientWidth);
      var ro=new ResizeObserver(function(){ if(capa.clientWidth){ a.mide(); setAncho(capa.clientWidth); } }); ro.observe(capa);
      if(document.fonts) Promise.all(["700 18px Manrope","500 18px Manrope"].map(function(x){ return document.fonts.load(x); })).then(function(){ if(vivo){ a.fuentes(); R.cal.dataset.listo="1"; } },function(){});
      // A cero: al volver de «sin ninguna» el ancho es el mismo, y sin cambiarlo no salían los botones de los días.
      return function(){ vivo=false; ro.disconnect(); a.fin(); R.suelo.fin(); R.suelo=null; api.current=null; setAncho(0); };
    },[vacia]);
    React.useEffect(function(){
      if(vacia) return undefined;
      var io=new IntersectionObserver(function(l){ if(api.current) api.current.aLaVista(activa&&l[l.length-1].isIntersecting); }); io.observe(R.cal);
      return function(){ io.disconnect(); if(api.current) api.current.aLaVista(false); };
    },[vacia,activa]);
    var antes=React.useRef(m);
    React.useLayoutEffect(function(){
      var a=api.current; if(!a){ linea(m.hoy.ym); return; }
      var h0=antes.current.hoy, otro=h0.ym!==m.hoy.ym||h0.d!==m.hoy.d, lim=R.o.min!==min||R.o.max!==max;
      R.o.hoy=m.hoy; R.o.min=min; R.o.max=max; antes.current=m;
      if(otro||lim) a.fuentes(); else a.refresca();
      if(!a.volando()) linea(a.mes());
    },[m,min,max,p.l10n,logos]);
    React.useLayoutEffect(function(){ if(R.lista) R.lista.classList.remove("fuera"); },[vista]);
    // Antes de que nadie mida la página con la lista nueva: medirla ya la recoloca.
    React.useInsertionEffect(function(){ if(R.suelo) R.suelo.aguanta(); },[vista,m]);
    React.useLayoutEffect(function(){ if(R.suelo) R.suelo[activa?"ajusta":"suelta"](); },[vista,m,activa,p.l10n]);
    React.useEffect(function(){ if(!activa) setFicha(null); },[activa]);
    React.useEffect(function(){ if(!snack) return undefined; var id=setTimeout(function(){ setSnack(null); },5000); return function(){ clearTimeout(id); }; },[snack]);
    p.infoRef.current=function(){ setFicha({modo:"info"}); };

    /* ---- Lo que se decide ---- */
    var avisa=function(txt,deshacer){ setSnack({txt:txt,deshacer:deshacer}); };
    var pon=function(c,fn){ set(function(s){ var x={}; x[c]=fn(s[c]); return Object.assign({},s,x); }); };
    // Quitar un recibo, o deshacer uno recién apuntado, es el camino entero de Plan: marcas, saldo, meses cerrados y nube.
    var quitar=useBillUndo(state,set,!!activa,function(tkn){
      if(mudo.current){ mudo.current=false; return; }
      var y=trasQuitar.current; trasQuitar.current=null; var vuelve=y&&y();
      avisa(y?y.txt:t("gb_removed"),function(){ quitar.undo(tkn); if(vuelve) vuelve(); });
    },function(k){ mudo.current=false; trasQuitar.current=null; p.showToast(t(k||"gb_undo_changed")); });
    /* De baja o suelta: se guardan las dos claves, la del turno (la que lee un móvil sin actualizar) y la del importe. */
    var ponBaja=function(series){
      var viejas={};
      pon("subsBaja",function(b){ var n=Object.assign({},b); series.forEach(function(x){ [x.key,csClave(x)].forEach(function(k){ if(!(k in viejas)) viejas[k]=n[k]; n[k]=x.lastMs; }); }); return n; });
      return function(){ pon("subsBaja",function(b){ var n=Object.assign({},b); Object.keys(viejas).forEach(function(k){ if(viejas[k]==null) delete n[k]; else n[k]=viejas[k]; }); return n; }); };
    };
    /* El único sitio que escribe en `subsDentro`: quita las que diga `fuera`, pone las nuevas con la hora de ahora (manda la última)
       y devuelve cómo dejar la lista como estaba, con todas las quitadas y no solo la que se veía. */
    var cambia=function(sale,nuevas){
      var viejas=[], ids=nuevas.map(function(x){ return x.id; }), mia=function(d){ return ids.indexOf(d.id)>=0; }, sella=function(l){ var a=Date.now(); return l.map(function(d,i){ return Object.assign({},d,{en:a+i}); }); };
      nuevas=sella(nuevas);
      pon("subsDentro",function(l){ l=l||[]; viejas=l.filter(function(d){ return mia(d)||sale(d,l); }); return l.filter(function(d){ return viejas.indexOf(d)<0; }).concat(nuevas); });
      return function(){ pon("subsDentro",function(l){
        return (l||[]).filter(function(d){ return !mia(d)&&!viejas.some(function(v){ return v.id===d.id; }); }).concat(sella(viejas.slice().sort(function(a,b){ return (a.en||0)-(b.en||0); }))); }); };
    };
    var nada=function(){ return false; };
    // La misma apuntada en dos móviles es una: se cambia o se quita entera.
    var igualQue=function(d){ var k=csDentro(state.subsDentro,d); return function(o,l){ return o.id===d.id||!!k&&csDentro(l,o)===k; }; };
    // Contestado queda para no volver a preguntarlo, aunque luego se quite.
    var contesta=function(ids){ return ids.filter(function(k,i){ return k&&ids.indexOf(k)===i&&m.sinDecir(k); }).map(function(k){ return {id:uid(),preg:k}; }); };
    // El recibo del que cuelga directamente; dentro de otra suscripción, ninguno.
    var directo=function(x){ return x.va?null:x.recibo; };
    var acciones={
      // «Suscripción» o «Recibo» en una del banco es «Pasar a Recibos»: entra en Plan con lo que cobra de verdad.
      recibo:function(it,tipo){
        var txt=tf(tipo==="sub"?"cs_s_sub":"cs_s_rec",{x:it.nombre});
        if(it.fijo){
          return avisa(txt,calSubsMarca(set,it.fijo.id,tipo));
        }
        var x=it.serie, cs=state.accounts||[], acc=cs.find(function(a){ return accRole(a)==="fijos"; })||cs.find(function(a){ return accRole(a)==="ambos"; });
        // Con cuentas, pero ninguna de recibos, se queda como estaba; sin ninguna cuenta no se inventa banco.
        var ent=(acc&&acc.ent)||(cs.length?"sabadell":"sin_banco"), m1=csAM(csMes(x.filas)).m;
        // Sin categoría, como los demás creadores: con ella, el mismo cobro desde otra tarjeta y otra categoría ya no lo pagaría.
        var n=conMesDeAlta({id:uid(),name:it.nombre,amount:x.ultimo,freq:x.per==="semana"?"semana":x.per==="anio"?"anual":x.cada===2?"bimestral":"mes",account:ent});
        if(x.per==="anio") n.months=[m1]; else if(x.per==="mes"&&x.cada===2) n.months=[0,1,2,3,4,5].map(function(i){ return (m1+1+2*i)%12+1; }).sort(function(a,b){ return a-b; });
        var d=csDia(x.filas,csLento(x)); if(x.per!=="semana"&&d) n.day=d;
        pon("fixed",function(l){ return (l||[]).concat([n]); });
        var desmarca=calSubsMarca(set,n.id,tipo);
        avisa(txt,function(){ mudo.current=true; desmarca(); quitar.remove(n.id); });
      },
      suelto:function(it){
        var ks=[it.serie.key,it.clave], mias=ks.filter(function(k){ return (state.subsDismissed||[]).indexOf(k)<0; });
        pon("subsDismissed",function(l){ return (l||[]).concat(mias.filter(function(k){ return (l||[]).indexOf(k)<0; })); });
        avisa(tf("cs_s_no",{x:it.nombre}),function(){ pon("subsDismissed",function(l){ return (l||[]).filter(function(k){ return mias.indexOf(k)<0; }); }); });
      },
      baja:function(it){
        var con=it.dos&&it.dos.recibo, txt=con?tf("cs_s_solo",{x:it.nombre,y:con.name}):tf("cs_s_baja",{x:it.nombre});
        if(!it.fijo) return avisa(txt,ponBaja([it.serie]));
        // Está en Recibos: dejarla quita el recibo, y eso sí cambia Plan. Se dice antes.
        return askConfirm({title:tf("gv5_sub_baja_q",{n:it.nombre}),sub:t("cs_baja_plan"),ok:t("gv5_sub_baja_si")}).then(function(ok){
          if(!ok) return;
          var y=function(){ return it.series.length?ponBaja(it.series):null; }; y.txt=txt; trasQuitar.current=y; quitar.remove(it.fijo.id);
        });
      },
      distintas:function(it){ avisa(t("cs_distintas"),cambia(nada,[Object.assign({},it.dos.dentro,{distinta:true})])); },
      misma:function(it,si){
        var x={id:uid(),clave:it.clave,misma:si}; if(it.duda.recibo) x.recibo=it.duda.recibo.id; else x.con=it.duda.item.clave;
        avisa(si?t("cs_s_misma"):t("cs_distintas"),cambia(nada,[x]));
      },
      dentro:function(it,o,era){
        var d=it.dentro||it.dos&&it.dos.dentro, sale=d?igualQue(d):nada;
        if(era) return avisa(tf(it.dentro?"cs_s_quitada":"cs_s_sinpar",{x:it.nombre}),cambia(sale,contesta([directo(d)])));
        // Apuntada hoy, cuenta desde este mes: los de antes no se saben.
        var x=Object.assign({desde:m.hoy.ym},d||{id:uid(),nombre:it.nombre,category:it.cat}); delete x.recibo; delete x.va; Object.assign(x,o.pon); if(it.clave) x.clave=it.clave;
        avisa(tf("cs_s_va",{x:it.nombre,y:o.nombre}),cambia(sale,[x].concat(contesta([d&&directo(d),o.preg||directo(x)]))));
      },
      // Varias de una vez en el mismo sitio. No llevan importe: van en lo que ya se paga.
      incluye:function(nombres,o){
        var l=nombres.map(function(n){ return Object.assign({id:uid(),nombre:n,category:"suscripciones",desde:m.hoy.ym},o.pon); });
        avisa(l.length===1?tf("cs_s_va",{x:nombres[0],y:o.nombre}):tf("cs_s_van",{n:l.length,y:o.nombre}),cambia(nada,l.concat(contesta([o.preg||directo(l[0])]))));
      },
      ninguna:function(f){ avisa(tf("cs_s_ning",{x:f.name}),cambia(nada,contesta([f.id]))); },
      nombre:function(it){
        askText({title:t("cs_llama"),mode:"text",value:it.nombre,ok:t("save"),chips:CONOCIDAS.slice(0,DE_ENTRADA).map(function(n){ return {v:n,label:n}; })}).then(function(raw){
          var n=nombreDe(raw), es=igualQue(it.dentro), l=state.subsDentro||[]; if(raw==null||!n||n===it.nombre) return;
          // Con el mismo id, para que siga dentro de ella lo que ya lo estaba. «Son distintas» se dijo del nombre de antes.
          avisa(tf("cs_s_nom",{x:n}),cambia(nada,l.filter(function(d){ return es(d,l); }).map(function(d){ var x=Object.assign({},d,{nombre:n}); delete x.distinta; return x; })));
        });
      }
    };
    // Dos toques seguidos no deciden dos veces: la hoja tarda en irse y el botón sigue debajo del dedo.
    var pulsada=function(){ var a=Date.now(); if(a-hecho.current<500) return true; hecho.current=a; return false; };
    var abre=function(it){
      var q=[0,1,2,3,4,5,6,7,8,9,10,11,12].reduce(function(r,i){ return r||m.mes(m.hoy.ym+i).cobros.find(function(c){ return c.key===it.key&&!c.suelto; })||null; },null);
      setFicha({modo:"ficha",it:it,q:q,imp:it.fijo?q&&q.imp!=null?q.imp:Number(it.fijo.amount)||null:it.serie?it.serie.ultimo:null,abre:!!(it.dentro&&!it.va),donde:m.donde(it)});
    };
    // Apuntar una o varias: las de un recibo por el que se pregunta (`f`) o, con el botón, las que sean y luego dónde van.
    var apunta=function(f){ setFicha({modo:"nueva",recibo:f||null,sel:[],propias:[],mas:false,donde:donde}); };
    var enFicha=function(fn){ setFicha(function(f){ return f&&Object.assign({},f,fn(f)); }); };
    var elige=function(n,solo){ enFicha(function(f){ var hay=f.sel.indexOf(n)>=0; return {sel:hay?solo?f.sel:f.sel.filter(function(x){ return x!==n; }):f.sel.concat(n)}; }); };

    var hoja=h(Hoja,{f:ficha,m:m,acciones:acciones,pulsada:pulsada,estrecho:estrecho,onClose:function(){ setFicha(null); },elige:elige,
      abreDonde:function(){ enFicha(function(){ return {abre:true}; }); }, masNombres:function(){ enFicha(function(){ return {mas:true}; }); },
      escribe:function(){ askText({title:t("cs_llama"),mode:"text",ok:t("ask_ok")}).then(function(raw){
        var n=nombreDe(raw); if(!n) return;
        enFicha(function(f){ return CONOCIDAS.concat(f.propias).indexOf(n)>=0?{}:{propias:f.propias.concat(n)}; }); elige(n,true);
      }); }});
    var preguntas=m.preguntas.map(function(f){ return h(Pregunta,{key:"p:"+f.id,f:f,estrecho:estrecho,abre:function(){ apunta(f); }}); });
    var nueva=donde.length>0&&h("button",{type:"button",className:"cs-nueva",onClick:function(){ apunta(null); }},cruz(2.6),t("cs_anade"));
    var aviso=snack&&ReactDOM.createPortal(h("div",{className:"cs-snack",role:"status","data-testid":"sub-aviso"},h("span",null,snack.txt),
      h("button",{type:"button",onClick:function(){ setSnack(null); snack.deshacer(); }},t("f_undo"))),document.body);
    var ref=function(k){ return function(e){ R[k]=e; }; };
    var refs=React.useMemo(function(){ return ["cal","quieta","anillas","hueco","ardilla","aro","lista"].reduce(function(a,k){ a[k]=ref(k); return a; },{}); },[]);
    if(vacia) return h("div",{className:"cs",ref:raiz},h("div",{className:"cs-vacio"},h("div",{"aria-hidden":true},h("svg",{width:34,height:34,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:3,strokeLinecap:"round",strokeLinejoin:"round"},h("path",{d:"M5 13l4.5 4.5L19 7"}))),t("cs_vacia")),
      preguntas,nueva&&h("div",{className:"cs-solo"},nueva),hoja,aviso);

    var k=vista.k, mes=m.mes(k), porDia={}, W=Math.min(ancho,520);
    mes.cobros.forEach(function(q){ if(q.dia) (porDia[q.dia]=porDia[q.dia]||[]).push(q); });
    var l=mes.cobros, titulo=alta(mesNom(k));
    if(vista.dia!=null&&porDia[vista.dia]){ l=porDia[vista.dia]; titulo=alta(fecha(k,vista.dia,{weekday:"long",day:"numeric",month:"long"})); }
    else if(k===m.hoy.ym&&l.length){ var pte=l.filter(function(q){ return !q.pag; }); titulo=t(pte.length?"cs_proximas":"cs_pagadas");
      // El cobro que no paga su recibo va con él: sin verlo no se entiende que siga pendiente.
      if(pte.length) l=l.filter(function(q){ return !q.pag||q.suelto&&pte.some(function(o){ return o.key===q.key; }); }); }
    var urge=function(q){ return !q.pag&&pide(q.item)||q.sinRecibo?1:0; };
    l=l.slice().sort(function(a,b){ return urge(b)-urge(a)||(a.dia||99)-(b.dia||99); });
    return h("div",{className:"cs"+(estrecho?" cs-estrecho":""),ref:raiz},
      h("section",{className:"cs-cal",ref:refs.cal,"data-cal":true,"data-noswipe":"1","data-testid":"sub-cal","aria-label":t("cs_aria"),onClick:function(e){
          var a=api.current; if(!a||a.comido(e)) return; var b=e.target.closest("button");
          if(b&&b.dataset.f){ if(!b.disabled) a.paso(+b.dataset.f); return; }
          if(a.volando()) return;
          var d=b&&b.dataset.d&&+b.dataset.d!==dia?+b.dataset.d:null; if(d==null&&dia==null) return; mcTickHaptic(); a.elige(d); marca(d);
        }},
        // Con la letra Enorme el calendario mide menos de 320 y la ardilla pisaba la «i»: encoge con él.
        h("div",{className:"cs-ardilla",ref:refs.ardilla,"aria-hidden":true,style:{zoom:Math.max(.6,Math.min(1,(W-150)/170))}},h(Ardilla)),
        h("div",{className:"cs-escena"},h("div",{className:"cs-taco"}),h("div",{className:"cs-taco"}),h("canvas",{className:"cs-quieta",ref:refs.quieta}),h("canvas",{className:"cs-anillas",ref:refs.anillas})),
        h("div",{ref:refs.hueco}),h("div",{className:"cs-aro",ref:refs.aro}),
        h("div",{className:"cs-toques"},
          [[-1,t("cs_mes_ant"),W-92,k>min],[1,t("cs_mes_sig"),W-50,k<max]].map(function(f){ return h("button",{key:"f"+f[0],type:"button",className:"cs-flecha","data-f":f[0],"aria-label":f[1],disabled:!f[3],style:{left:f[2],top:18.5,width:44,height:44}}); }),
          // Solo se tocan los días que tienen algo que enseñar.
          W>0&&api.current?Object.keys(porDia).map(function(d){
            var c=api.current.centro(k,+d);
            return h("button",{key:k+"-"+d,type:"button","data-d":d,"aria-pressed":dia===+d,style:{left:c.x-c.w/2,top:c.y-c.h/2,width:c.w,height:c.h},
              "aria-label":fecha(k,+d,{day:"numeric",month:"long"})+": "+porDia[d].map(function(q){ return q.nombre+(q.dentro?", "+tf("cs_vacon",{x:q.con}):" "+euros(q.imp)+(q.suelto?", "+t("cs_aparte"):q.pag?", "+t("cs_pagada"):q.dos?", "+t("cs_dos"):pide(q.item)?", "+t("cs_revisar"):"")); }).join("; ")});
          }):null)),
      h("section",{className:"cs-lista",ref:refs.lista,"data-testid":"sub-lista"},h("div",{className:"cs-tit"},h("h2",null,titulo),nueva),
        // Se pregunta en el mes de hoy; mirando otro mes o un día, no.
        k===m.hoy.ym&&vista.dia==null&&preguntas,
        l.map(function(q,i){ return h(Fila,{key:q.key+"-"+(q.dia||0)+"-"+i,q:q,ym:k,hoy:m.hoy,abre:abre,estrecho:estrecho}); })),
      hoja,aviso);
  }
  window.calSubsModelo=csModelo;
  // «Es una suscripción» en la ficha de un recibo: a la luz o al seguro no se les ofrece, salvo que se marcaran a mano como recibo.
  // Qué es un recibo: la respuesta nueva sustituye a las de antes, y devuelve cómo dejarlas como estaban.
  function calSubsMarca(set,id,tipo){
    var viejas=[], n={id:uid(),fijo:id,tipo:tipo,en:Date.now()}, es=function(d){ return !!d.tipo&&d.fijo===id; };
    set(function(s){ var l=s.subsDentro||[]; viejas=l.filter(es); return Object.assign({},s,{subsDentro:l.filter(function(d){ return !es(d); }).concat([n])}); });
    return function(){ set(function(s){ return Object.assign({},s,{subsDentro:(s.subsDentro||[]).filter(function(d){ return d.id!==n.id; }).concat(viejas)}); }); };
  }
  window.calSubsMarca=calSubsMarca;
  window.calSubsPuede=function(s,f){ var d=csUltima(s,function(d){ return d.tipo&&d.fijo===f.id; }); return csTipoFijo(s,f)!=="sub"&&(!!d&&d.tipo==="recibo"||csTipo(f.name,f.category==="recibos"?"":f.category)!=="recibo"); };
  /* Gastos se repinta entero al cambiar de pestaña, también al ir de Inicio a Plan, y este calendario iba detrás sin verse: 31 ms
     de fechas dentro del toque (traza con la CPU x6, 23/12/2026). Solo se repinta si cambia algo que lee. `showToast` nace nueva
     en cada pintado de App y hace siempre lo mismo; el tema lo mira la ardilla en <html>, por eso va aparte. */
  var Quieto=React.memo(Calendario,function(a,b){ return ["m","state","set","activa","l10n","tema"].every(function(k){ return a[k]===b[k]; }); });
  window.CalendarioSubs=function CalendarioSubs(p){ return h(Quieto,Object.assign({},p,{tema:document.documentElement.dataset.theme})); };
})();
