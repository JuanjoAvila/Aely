/* CALENDARIO DE SUSCRIPCIONES, las cuentas (Gastos › Suscripciones, 23/12/2026). Va delante de
   calendario-subs.js en el mismo fichero publicado; aquí no se pinta nada y las pruebas lo cargan solo.
   No hay motor nuevo: qué se repite lo dice `detectSubscriptions`, qué está pagado `fixedPaymentState`, y
   el importe y el día de un recibo `occAmountIn` y `dayIn`, para que nunca diga otra cosa que Recibos.
   Lo que no se sabe es null y se pinta «—»: no suma. Mirar no guarda nada. */

/* Suscripción es lo que puede dejar mañana sin que pase nada; móvil, luz, agua, seguro o alquiler son
   recibos. Manda lo que él marcó, luego la categoría si dice algo, y si es genérica el nombre: el
   clasificador pone «ocio» a Netflix y «recibos» a una telefónica. → "sub", "recibo" o null (no se sabe). */
const CS_CAT={agua:"recibo",luz:"recibo",gas:"recibo",telefonia:"recibo",seguros:"recibo",vivienda:"recibo",
  tasas:"recibo",suscripciones:"sub",gaming:"sub",ia:"sub"};
const CS_GENERICA={ocio:1,recibos:1,otros:1};
const CS_SUB=/\b(netflix|spotify|disney|disneyplus|hbo|hbomax|prime video|primevideo|amazon prime|amznprime|youtube|youtubepremium|icloud|itunes|apple com bill|apple music|apple tv|google one|google storage|dropbox|onedrive|microsoft 365|office 365|microsoft365|adobe|playstation|psn|xbox|nintendo|dazn|movistar plus|filmin|audible|kindle|twitch|crunchyroll|deezer|tidal|openai|chatgpt|claude ai|anthropic|canva|notion|strava|duolingo|basic fit|basicfit|mcfit|gimnasio|gym|fitness|patreon|nordvpn|1password|skyshowtime|storytel)\b/;
const CS_REC=/\b(movistar|vodafone|orange|yoigo|masmovil|pepephone|lowi|digi|o2|simyo|jazztel|euskaltel|adamo|finetwork|mapfre|linea directa|allianz|axa|mutua|generali|zurich|sanitas|adeslas|dkv|asisa|securitas|prosegur|verisure|iberdrola|endesa|naturgy|octopus|holaluz|totalenergies|aigues|aguas|alquiler|comunidad|hipoteca|ayuntamiento|ibi|seguro|seguros)\b/;
function csTipo(nombre,cat,tipo){
  if(tipo==="sub"||tipo==="recibo") return tipo;
  if(CS_CAT[cat]) return CS_CAT[cat];
  if(cat&&!CS_GENERICA[cat]) return null;
  const n=recNorm(nombre);
  // «Movistar Plus» antes que «Movistar»: el nombre de la suscripción es el más largo.
  if(CS_SUB.test(n)) return "sub";
  return CS_REC.test(n)||cat==="recibos"?"recibo":null;
}

const CS_DIA=864e5;
function csYm(y,m){ return y*12+m-1; }
function csAM(ym){ return {y:Math.floor(ym/12), m:ym%12+1}; }
function csYmDe(ds){ return Number(ds.slice(0,4))*12+Number(ds.slice(5,7))-1; }
function csFin(ym){ const a=csAM(ym); return new Date(a.y,a.m,0).getDate(); }
function csCent(x){ return Math.round(Number(x)*100); }
function csPone(m,k,v){ const a=m.get(k); if(a) a.push(v); else m.set(k,[v]); }

/* Las series del banco, con dos arreglos que a la lista de antes no le hacían falta y a un calendario sí:
   · una subida de precio parte los cobros en dos series del mismo comercio: si una acaba donde empieza la
     otra es la misma, y la vieja no se sigue anunciando;
   · los dos primeros cobros con el precio nuevo aún no forman serie: alargan la de antes. */
function csSeries(subs, expenses, corte){
  const porTienda=new Map();
  (subs||[]).forEach(function(sp){
    csPone(porTienda,sp.mkey||sp.key,{key:sp.key,claves:[sp.key],mkey:sp.mkey||sp.key,nombre:sp.name,cat:sp.cat,per:sp.per,cada:sp.cada||1,
      filas:(sp.todos||sp.ult).slice().sort(function(a,b){ return a.ms-b.ms; })});
  });
  const sueltas=new Map(), usadas=new Set();
  porTienda.forEach(function(l){ l.forEach(function(x){ x.filas.forEach(function(r){ usadas.add(r.e); }); }); });
  (expenses||[]).forEach(function(e){
    if(!e||!(e.amount>0)||usadas.has(e)||e.reciboId||e.debtId||e.possibleDup||e.autoGemelo) return;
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
    l.sort(function(a,b){ return a.filas[0].ms-b.filas[0].ms; });
    const series=[];
    l.forEach(function(x){
      const de=series.filter(function(v){ return v.per===x.per&&pasos(v,ult(v).ms,x.filas[0].ms)&&cerca(ult(v).amount,x.filas[0].amount); })
        .sort(function(a,b){ return Math.abs(ult(a).amount-x.filas[0].amount)-Math.abs(ult(b).amount-x.filas[0].amount); })[0];
      if(!de) return series.push(x);
      de.filas=de.filas.concat(x.filas); de.claves=x.claves.concat(de.claves); de.key=x.key; de.cada=x.cada; de.nombre=x.nombre; de.cat=x.cat;
    });
    (sueltas.get(k)||[]).sort(function(a,b){ return a.ms-b.ms; }).forEach(function(r){
      const de=series.filter(function(v){ return pasos(v,ult(v).ms,r.ms)&&cerca(ult(v).amount,r.amount); })
        .sort(function(a,b){ return Math.abs(ult(a).amount-r.amount)-Math.abs(ult(b).amount-r.amount); })[0];
      if(de) de.filas.push(r);
    });
    series.forEach(function(x){
      x.lastMs=ult(x).ms; x.ultimo=ult(x).amount;
      // Viva con la misma vara que `detectSubscriptions`, ya con los cobros añadidos.
      x.viva=x.per==="mes"?x.lastMs>=corte.mes:x.lastMs>=corte.hoy-(x.per==="semana"?21:400)*CS_DIA;
      out.push(x);
    });
  });
  return out;
}

/* A qué recibo corresponde cada serie. Un comercio es de un recibo si se llama igual, si alguna fila suya
   lleva su marca o si el motor lo da por pagado con ella (lo que ya hace `subsDeRecibos`); y, sin nada de
   eso, si comparten palabra Y céntimos Y día (±3). Solo la palabra no basta: «Google One» escondía a
   YouTube (revisión de dinero del 11/11). → Map(serie → recibo) y el Set de series que sobran. */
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
  porTienda.forEach(function(l,k){
    const fs=tiendas.get(k);
    if(!fs){
      l.forEach(function(x){
        const dia=csDia(x.filas);
        const f=fijos.find(function(f){ return recNameMatch(f.name,x.nombre)&&csCent(fixedBancoIn(f,hoy.m,hoy.y))===csCent(x.ultimo)&&dayIn(f)&&Math.abs(dayIn(f)-dia)<=3; });
        if(f) enlace.set(x,f);
      });
      return;
    }
    // Un comercio que cobra dos cosas: cada serie con el recibo del importe más cercano, uno a uno.
    const pares=[];
    l.forEach(function(x){ fs.forEach(function(f){ const b=fixedBancoIn(f,hoy.m,hoy.y); if(l.length===1||recAmtClose(b,x.ultimo)) pares.push([Math.abs(b-x.ultimo),x,f]); }); });
    const dados=new Set();
    pares.sort(function(a,b){ return a[0]-b[0]; }).forEach(function(p){ if(!enlace.has(p[1])&&!dados.has(p[2])){ enlace.set(p[1],p[2]); dados.add(p[2]); } });
    l.forEach(function(x){ if(!enlace.has(x)) sobran.add(x); });
  });
  return {enlace:enlace, sobran:sobran, filas:filas, porId:porId};
}
// El día en que suele cobrar: el mayor de los tres últimos. Un 31 cobrado el 30 vuelve al 31.
function csDia(filas){ return filas.slice(-3).reduce(function(d,r){ return Math.max(d,recDay(r.e.date)||0); },0)||null; }

/* EL MODELO: qué suscripciones hay y qué cobra cada mes. `subs` = `detectSubscriptions(...)`, que Gastos ya
   tiene calculado. Cada mes se calcula al pedirlo y se guarda. */
function csModelo(s, subs, ahora){
  const p=madridYmdParts(ahora!=null?ahora:Date.now()), hoy={y:p.y,m:p.m,d:p.d}; hoy.ym=csYm(hoy.y,hoy.m);
  const corte={hoy:new Date(hoy.y,hoy.m-1,hoy.d).getTime(), mes:new Date(hoy.y,hoy.m-3,1).getTime()};
  const series=csSeries(subs,s.expenses,corte), en=csEnlaces(s,series,hoy);
  const fuera=new Set(s.subsDismissed||[]), bajas=s.subsBaja||{}, items=[], porFijo=new Map();
  en.enlace.forEach(function(f,x){ csPone(porFijo,f.id,x); });
  const deFijo=function(f){
    const vistas=new Set(), filas=[];
    (porFijo.get(f.id)||[]).forEach(function(x){ x.filas.forEach(function(r){ if(!vistas.has(r.e)){ vistas.add(r.e); filas.push(r); } }); });
    (en.filas.get(f.id)||[]).forEach(function(e){ if(!vistas.has(e)&&e.amount>0){ vistas.add(e); filas.push({ms:dateMs(e.date),amount:e.amount,e:e}); } });
    return filas.sort(function(a,b){ return a.ms-b.ms; });
  };
  (s.fixed||[]).forEach(function(f){
    if(!f) return;
    // Lo que ya está en Recibos y no se sabe qué es no se pregunta: es un recibo.
    if(csTipo(f.name,f.category,f.tipo)!=="sub") return;
    const l=porFijo.get(f.id)||[];
    items.push({key:"f:"+f.id,nombre:f.name,cat:f.category||(l[0]&&l[0].cat)||"suscripciones",fijo:f,filas:deFijo(f),
      per:f.freq==="semana"?"semana":f.freq==="anual"||f.freq==="año"?"anio":"mes",mkeys:l.map(function(x){ return x.mkey; }).concat(catKey(f.name))});
  });
  series.forEach(function(x){
    if(en.enlace.has(x)||x.claves.some(function(k){ return fuera.has(k); })) return;
    const tipo=csTipo(x.nombre,x.cat);
    if(tipo==="recibo"||(en.sobran.has(x)&&tipo!=="sub")) return;
    const baja=x.claves.reduce(function(b,k){ return bajas[k]!=null?Math.max(b,bajas[k]):b; },-Infinity);
    items.push({key:x.key,nombre:x.nombre,cat:x.cat,serie:x,filas:x.filas,per:x.per,cada:x.cada,mkeys:[x.mkey],ojo:!tipo,
      baja:baja>-Infinity&&!(x.lastMs>baja), vuelve:baja>-Infinity&&x.lastMs>baja, viva:x.viva});
  });
  // Lo que va dentro de un recibo. Su pareja es la misma suscripción cobrada además por separado.
  const GENERICO=/^(video|musica|series|deporte|nube|prensa|music|sport|esports|cloud|news|premsa|nuvol)$/;
  const dentro=(s.subsDentro||[]).filter(function(d){ return d&&d.id; }).map(function(d){
    const f=en.porId.get(d.recibo)||null, n=catKey(d.nombre);
    const par=items.find(function(it){
      if(it.baja||(it.serie&&!it.viva)) return false;
      if(d.clave&&(it.key===d.clave||(it.serie&&it.serie.claves.indexOf(d.clave)>=0))) return true;
      return it.mkeys.indexOf(n)>=0||!GENERICO.test(recNorm(d.nombre))&&recNameMatch(d.nombre,it.nombre);
    })||null;
    const x={key:"d:"+d.id,nombre:d.nombre,cat:d.category||"suscripciones",dentro:d,recibo:f,filas:[],par:par};
    if(par&&!d.distinta){ par.dos=x; x.dos=par; }
    return x;
  });
  const deMes=function(it,ym){ return it.filas.filter(function(r){ return csYmDe(String(r.e.date))===ym; }); };
  const cobro=function(it,dia,imp,pag,mas){ return Object.assign({item:it,key:it.key,nombre:it.nombre,cat:it.cat,dia:dia,imp:imp,pag:pag,dentro:false,ojo:!!it.ojo,dos:!!it.dos},mas); };
  /* Un cobro que el banco apuntó del 1 al 4 cuando su día es a final de mes es el del mes de antes: el de
     este mes sigue pendiente. Solo si aquel mes no tuvo el suyo. */
  const cubre=function(it,ym,filas,dia){
    return filas.some(function(r){ return !(dia>=26&&recDay(r.e.date)<=4&&!deMes(it,ym-1).length); });
  };
  const pagoDe=function(f,ym){
    const a=csAM(ym); if(ym>hoy.ym) return null;
    const st=fixedPaymentState(s,f,a.y,a.m,ym===hoy.ym?hoy.d:csFin(ym));
    return st.paid?st:null;
  };
  const semanas=function(it,ym,imp){
    const out=[], ult=it.filas[it.filas.length-1]; if(!ult) return out;
    const b=String(ult.e.date).slice(0,10).split("-").map(Number), a=csAM(ym), fin=csFin(ym), base=Date.UTC(b[0],b[1]-1,b[2]);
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
    if(out.length&&cubre(it,ym,filas,dia)) return out;
    let toca=occursIn(f,a.m,a.y);
    // Anual apuntado sin mes: el del último cobro que se conoce.
    if(!toca&&it.per==="anio"&&!chargeMonths(f).length&&it.filas.length) toca=(ym-csYmDe(String(it.filas[it.filas.length-1].e.date)))%12===0;
    if(!toca||fixedSinCobroIn(f,a.y,a.m)) return out;
    const st=!out.length&&pagoDe(f,ym);
    if(st) return [cobro(it,cleanDay(st.day),compartido||!(st.paidAmount>0)?mio:Number(st.paidAmount),true)];
    if(ym<hoy.ym) return out;
    const anual=it.per==="anio"&&!chargeMonths(f).length?num(f.amount):mio;
    return out.concat(cobro(it,cleanDay(dia),anual,false));
  };
  const serieEn=function(it,ym){
    const x=it.serie, filas=deMes(it,ym), out=filas.map(function(r){ return cobro(it,recDay(r.e.date),r.amount,true,{fila:r.e}); });
    if(ym<hoy.ym||it.baja||!x.viva) return out;
    if(x.per==="semana") return out.concat(semanas(it,ym,x.ultimo));
    const dia=csDia(x.filas), pasan=ym-csYmDe(String(x.filas[x.filas.length-1].e.date));
    if(out.length&&cubre(it,ym,filas,dia)) return out;
    if(x.per==="anio"&&pasan%12!==0||x.per==="mes"&&x.cada>1&&pasan%x.cada!==0) return out;
    return out.concat(cobro(it,Math.min(dia,csFin(ym)),x.ultimo,false));
  };
  const dentroEn=function(it,ym,yaSale){
    if(it.dos&&yaSale.has(it.dos.key)) return [];
    const f=it.recibo, d=it.dentro;
    if(!f) return ym===hoy.ym?[cobro(it,null,null,false,{dentro:true,sinRecibo:true,dos:false})]:[];
    if(d.desde>0&&ym<d.desde||fixedSinCobroIn(f,csAM(ym).y,csAM(ym).m)) return [];
    const a=csAM(ym), st=occursIn(f,a.m,a.y)&&pagoDe(f,ym);
    if(!occursIn(f,a.m,a.y)||ym<hoy.ym&&!st) return [];
    return [cobro(it,cleanDay(st?st.day:dayIn(f,a.m,a.y)),null,!!st,{dentro:true,con:f.name,dos:false})];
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
  const todos=items.concat(dentro);
  return {hoy:hoy, mes:mes, items:todos,
    item:function(k){ return todos.find(function(it){ return it.key===k; })||null; },
    // Las que piden una respuesta: lo cuenta el globito del icono.
    ojos:items.filter(function(it){ return !it.baja&&(it.ojo&&it.viva||it.vuelve&&it.viva||it.dos); }).length+dentro.filter(function(it){ return !it.recibo; }).length};
}
