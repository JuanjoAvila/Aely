/* «VER CUÁLES HAN SUBIDO», en el chat de la ardilla (24/12/2026): qué suscripciones han subido, marcar las que sobran,
   ir a su página de baja y avisar si vuelven a cobrar. Sale a public/chat-bajas.js, aparte del chat: el aviso tiene que
   llegar sin abrirlo, y la app solo pide este fichero si hay algo vigilado. */

/* ---- 1. Quién ha subido ----
   Los cobros son los del calendario (`csModelo`): ya sabe cuáles son de cada una y de qué cuenta. Una subida son DOS
   precios fijos, al céntimo, cada uno en dos periodos distintos y el nuevo mayor. Con un solo cobro no se sabe si es el
   precio nuevo, una prorrata o un cobro doble, y no se dice. Lo anual, con uno y un año entre los dos: como en `csPrecio`,
   no se espera otro año para creérselo. Una pagada en otra moneda cambia de céntimos cada mes: no tiene precio fijo en
   euros, así que tampoco sale. La devolución es negativa y no llega al calendario. */
/* Cuántas veces cobra al año (`n`) y cada cuántos meses (`cada`; 0 si van salteados), y los días del hueco más corto (`min`). Un recibo trae `per:"mes"` aunque sea
   trimestral: sus meses son los que marca Recibos, y contarlo como mensual triplicaba el ahorro (repaso del 24/12). */
function cbCadencia(it){
  if(it.per==="semana") return {n:FREQ_M.semana*12/(it.cada||1),cada:0,min:7*(it.cada||1)};
  const anual=it.per==="anio";
  const mes=365.25/12;
  if(!it.fijo) return {n:(anual?1:12)/(it.cada||1),cada:(anual?12:1)*(it.cada||1),min:(anual?12:1)*(it.cada||1)*mes};
  const ms=chargeMonths(it.fijo), n=ms.length||(anual?1:12);
  const van=ms.length?ms.map(function(m,i){ return (ms[(i+1)%n]-m+11)%12+1; }):[12/n];
  return {n:n,cada:van.every(function(x){ return x*n===12; })?12/n:0,min:Math.min.apply(null,van)*mes};
}
/* Qué parte de cada cargo es suya. En un recibo compartido el banco cobra el total y todas las pantallas cuentan lo suyo; se
   guarda la proporción porque el precio que acaba de subir puede no estar aún en el recibo. */
function cbParte(it,hoy){
  const f=it.fijo; if(!f) return 1;
  for(let i=0;i<12;i++){
    const a=csAM(hoy.ym+i); if(!occursIn(f,a.m)||fixedSoloMes(f,a.y,a.m)) continue;
    const mio=Number(occAmountIn(f,a.m,a.y)), banco=Number(fixedBancoIn(f,a.m,a.y));
    return mio>=0&&banco>0&&csCent(mio)!==csCent(banco)?mio/banco:1;
  }
  return 1;
}
function cbNiveles(it){
  const medio=cbCadencia(it).min*CS_DIA/2, out=[];
  it.filas.filter(function(r){ return csFirme(r.e)&&r.amount>0; }).forEach(function(r){
    const u=out[out.length-1], c=csCent(r.amount);
    if(u&&u.c===c&&(u.e.origCur||"")===(r.e.origCur||"")){ if(r.ms-u.ms>medio){ u.n++; u.ms=r.ms; } }
    else out.push({c:c,n:1,ini:r.ms,ms:r.ms,ym:csYmDe(String(r.e.date)),e:r.e});
  });
  return out;
}
// Lo que pesa al mes, en céntimos: con ellos se suma, y así el botón dice justo la suma de lo marcado.
function cbMensual(it,c){ return Math.round(c*cbCadencia(it).n/12); }
/* De este último año: «desde marzo» no puede ser el marzo de hace dos. */
function cbSubidas(m, vigila){
  return m.items.filter(function(it){
    // Lo que el calendario no sabe si es una suscripción (`ojo`: la academia, la peluquería) no se ofrece para quitar.
    const u=it.filas[it.filas.length-1]; if(!u||it.dentro||it.baja||it.ojo||cbVigilada(it,vigila)) return false;
    return it.serie?it.viva:u.ms>=new Date(m.hoy.y,m.hoy.m-2-Math.max(1,Math.ceil(12/cbCadencia(it).n)),1).getTime();
  }).map(function(it){
    const cad=cbCadencia(it), anual=cad.n===1, min=anual?1:2, l=cbNiveles(it), a=l.pop();
    // El precio de antes es el último que fue fijo: un cobro suelto entre los dos no lo es.
    const de=l.filter(function(x){ return x.n>=min; }).pop();
    if(!a||!de||a.n<min||a.ym<m.hoy.ym-11||anual&&(a.ini-de.ms<300*CS_DIA||a.c>de.c*1.6)) return null;
    // Cobrada en otra moneda, o cambiada de moneda: los euros se mueven solos. Sube si sube en la suya.
    const x=de.e, y=a.e;
    if((x.origCur||"")!==(y.origCur||"")||y.origCur&&!(Math.abs(y.origAmount)>Math.abs(x.origAmount))) return null;
    const p=cbParte(it,m.hoy), ca=Math.round(a.c*p), cd=Math.round(de.c*p), mes=cbMensual(it,ca);
    if(ca<=cd) return null;
    return {key:it.key,nombre:it.nombre,cat:it.cat,per:it.per,cobros:cad.n,cada:cad.cada,parte:p!==1,de:cd/100,a:ca/100,desde:a.ym,mes:mes,mas:mes-cbMensual(it,cd),item:it};
  }).filter(Boolean).sort(function(a,b){ return b.mas-a.mas||b.mes-a.mes||(a.nombre<b.nombre?-1:1); });
}
function cbSuma(l,campo){ return l.reduce(function(t,x){ return t+x[campo]; },0)/100; }

/* Los puntos de las barras: qué ha subido en cada mes que se ve (`yms`: "2026-01"…), con la misma lista que abre el botón. Solo las de la
   categoría de la tarjeta (`cat`): sobre las barras de Súper, «Sube Netflix» daba a entender que el súper subió por ella. */
function cbDeAqui(l,cat){ return l.filter(function(x){ return catOf(x.cat).id===cat; }); }
function cbMarcas(l,yms){
  const por={};
  l.forEach(function(x){ const a=csAM(x.desde), i=yms.indexOf(a.y+"-"+String(a.m).padStart(2,"0")); if(i>=0) (por[i]=por[i]||[]).push(x); });
  return por;
}
/* Los pone en la tarjeta de la respuesta (`d`: sus `datos`). Al pasar el dedo por un mes con punto se dice cuál sube, y así lo oye
   también quien usa lector de pantalla. Va en el sitio de «X más que en enero», como en la maqueta; pero si esa línea avisa de algo
   (mes a medias, sin gastos, el de partida), detrás. */
function cbPuntos(tarjeta,d,l){
  const b=tarjeta&&tarjeta.barras; if(!b||!d||!d.yms) return;
  const por=cbMarcas(cbDeAqui(l,d.id),d.yms), al=b.al; b.marcas=Object.keys(por).map(Number); if(!b.marcas.length) return;
  b.al=function(i){
    const r=al(i), s=por[i]; if(!s) return r;
    const n=s.length, dice=n>2?tf("cb_mn",{n:t("cb_nums").split("|")[n-2]||n}):tf(n===1?"cb_m1":"cb_m2",{n:s.map(function(x){ return x.nombre; }).join(t("cb_y"))});
    const sola=d.vals[i]!=null&&d.de!=null&&i!==d.de&&d.yms[i]!==d.hoy.ym&&d.yms[i]!==d.medias&&!(d.ultimo&&i===d.en);
    return Object.assign({},r,{bien:false,sub:sola||!r.sub?dice:r.sub+". "+dice});
  };
}

/* ---- 4 y 5. La vigilancia ----
   Va en el estado de la persona y en dos listas con `id`, que es lo que la sincronización une fila a fila:
   · `subsVigila`: qué se vigila y desde qué día;
   · `subsAvisado`: los cargos ya avisados. Aparte, porque quitar la vigilancia en un móvil mientras el otro avisa la
     resucitaba si las dos cosas iban en la misma fila (entre una baja y una edición se queda la edición). */
const CB_DIA=864e5;
function cbHoy(ms){ const p=madridYmdParts(ms); return p.ym+"-"+String(p.d).padStart(2,"0"); }
// La regla del día es `diaMadrid`; aquí solo lo que ella no lee: una fecha que no sea texto o en otro formato.
function cbDia(e){ const d=typeof e.date==="string"?diaMadrid(e.date):""; return /^\d{4}-\d{2}-\d{2}$/.test(d)?d:cbHoy(dateMs(e.date)); }
/* De quién es un cargo. Se llama como dice `merchant`; `obName`, lo que manda el banco, puede ser solo quien cobra por otros
   (PayPal, Google…) y ahí coinciden compras que no tienen nada que ver. No hay lista de cobradores que valga, así que la regla es
   una para todos (repasos del 24/12): el nombre no basta, tiene que cuadrar el importe.
   · se llama igual: el mismo importe avisa; uno parecido (de la mitad al doble) avisa sin afirmar que es ella; otro, no;
     Con compras sueltas de ese mismo nombre (`sueltas`: la suscripción llega como «Amazon» y allí también se compra), solo el importe
     exacto y sin afirmarlo: si no, cada compra era un aviso;
   · el cargo alarga el nombre: puede ser la sucursal, o una compra cualquiera de quien cobra («Amazon Marketplace»). Solo avisa el importe exacto;
   · el cargo dice menos («Amazon», vigilada «Amazon Prime»), o solo coincide lo del banco: con el importe exacto, y sin afirmarlo.
   `comercioBase` quita el código de detrás («SPOTIFY P2A4B1»). */
function cbNombre(x){ return sinComercioReal(x)?"":comercioBase(x)||catKey(x); }
function cbNombres(e){ return [cbNombre(e.merchant),cbNombre(e.obName)].filter(function(k,i,l){ return k&&l.indexOf(k)===i; }); }
/* Cómo se llama el cargo `k` respecto a los nombres `l`: 3 igual, 2 lo alarga, 1 dice menos, 0 es otro. `comercioParecido` no dice cuál de los
   dos es el corto; con una palabra de más detrás de uno, solo sigue casando si el otro no lo alarga. El dominio del final no alarga:
   «NETFLIX.COM» es «Netflix». Si detrás hay algo más («APPLE.COM/BILL»), se queda. */
function cbSinDominio(k){ return String(k||"").replace(/^(.{2,})[ .](com|es|net)$/,"$1"); }
function cbCasa(l,k){
  k=cbSinDominio(k);
  return !k?0:(l||[]).map(cbSinDominio).reduce(function(a,x){
    return Math.max(a,x===k?3:!comercioParecido(x,k)?0:!comercioParecido(x+" zz",k)?2:comercioParecido(x,k+" zz")?3:1);
  },0);
}
function cbSuyo(v,e){
  const n=cbNombres(e), c=csCent(e.amount), mio=csCent(v.imp), como=cbCasa(v.tiendas,n[0]);
  if(c===mio) return como>1&&!v.sueltas?"si":n.some(function(k){ return cbCasa(v.tiendas,k)||cbCasa(v.banco,k); })?"duda":null;
  return como===3&&!v.sueltas&&c>=mio*0.5&&c<=mio*2?"duda":null;
}
// Los cargos de ese comercio, cuesten lo que cuesten, y los que cuadran con ella: entre estos se buscan las otras que cobra.
function cbDeAlli(v,e){ return cbCasa(v.tiendas,cbNombres(e)[0])>1||!!cbSuyo(v,e); }
// Un cobro de verdad: ni ingreso, ni traspaso, ni el posible repetido, que es el mismo cargo leído dos veces.
function cbCargo(e){ return !!e&&e.amount>0&&!e.possibleDup&&!e.autoGemelo&&!CAT_NEUTRAS[e.category]&&e.category!=="ingreso"; }
function cbVigilada(it,vigila){
  return (vigila||[]).find(function(v){ return v&&v.per===it.per&&it.filas.some(function(r){ return csCent(r.amount)===csCent(v.imp)&&cbCasa(v.tiendas,cbNombres(r.e)[0])>1; }); })||null;
}
/* ¿Se compra además en ese comercio, con su mismo nombre? Una serie cobra una vez por periodo: compra suelta es la que cae donde ella YA ha
   cobrado, y hacen falta dos periodos distintos del último año (una sola puede ser un cambio de plan a mitad de mes). Mirar solo el
   precio tomaba por compras el alta prorrateada, la promoción y las subidas de antes, que el calendario deja fuera, y callaba la
   subida siguiente (repaso 4, 24/12). `l`: los cargos con su nombre que no están en `filas`; `d`: los días del periodo. */
function cbSueltas(filas, l, otras, d, ahora){
  const P=d*CB_DIA, cerca=Math.min(P*0.2,10*CB_DIA), junto=Math.min(P*0.5,5*CB_DIA), pone=function(ms,c){ return {ms:ms,c:c}; };
  const suyos=filas.map(function(r){ return pone(r.ms,csCent(r.amount)); }), van=[], es=function(x){ return function(y){ return Math.abs(x.ms-y.ms)<=junto&&Math.abs(x.c-y.c)<=y.c*0.02; }; };
  // El mismo cargo leído por la notificación y por el banco es uno.
  l.map(function(e){ return pone(dateMs(e.date),csCent(e.amount)); }).sort(function(a,b){ return a.ms-b.ms; }).forEach(function(x){ if(!suyos.some(es(x))&&!van.some(es(x))) van.push(x); });
  const quita=function(x){ van.splice(van.indexOf(x),1); };
  // Los suyos que el calendario apartó: caen a un periodo de otro suyo, donde no hay ninguno.
  for(let i=0;i<suyos.length;i++) [-P,P].forEach(function(p){
    const t=suyos[i].ms+p; if(suyos.some(function(y){ return Math.abs(y.ms-t)<P*0.5; })) return;
    const x=van.filter(function(y){ return Math.abs(y.ms-t)<=cerca; }).sort(function(a,b){ return Math.abs(a.ms-t)-Math.abs(b.ms-t); })[0];
    if(x){ quita(x); suyos.push(x); }
  });
  // Lo que sobra, uno por periodo y con importe estable (otra moneda, o subiendo), es otra suscripción: tres seguidos, y solo una así,
  // que de quien compra cada semana salen varias.
  let otra=[];
  van.forEach(function(x){
    const g=[x]; van.forEach(function(y){ const u=g[g.length-1]; if(Math.abs(y.ms-u.ms-P)<=cerca&&y.c>=u.c*0.9&&y.c<=u.c*1.35) g.push(y); });
    if(g.length>2&&g.length>otra.length) otra=g;
  });
  otra.forEach(quita);
  const precios=new Set(filas.map(function(r){ return csCent(r.amount); }).concat(otras.map(function(o){ return o.c; }))), en=new Set(), tramo=P>300*CB_DIA?30.4*CB_DIA:P;
  van.forEach(function(x){
    if(precios.has(x.c)||ahora-x.ms>365*CB_DIA) return;
    const u=suyos.reduce(function(a,y){ return y.ms<=x.ms&&y.ms>a?y.ms:a; },0);
    // De una anual, los meses cuentan por separado: si no, un año entero de compras sería un solo periodo.
    if(x.ms-u<P) en.add(u+"|"+Math.floor((x.ms-u)/tramo));
  });
  return en.size>1;
}
/* Lo que se guarda al marcarla. Sin ningún nombre (`tiendas` vacía) no hay a quién vigilar, y la hoja lo dice.
   `otras`: lo demás que cobra ese comercio y se repite (dos suscripciones), con su
   importe, su último cobro y cada cuántos días: con eso se sabe qué cargos son de la que sigue activa. `vistos`: los
   retenidos y los del día, que ya estaban; al confirmarse entran con fecha de después y no son un cobro nuevo. Aquí vale también el
   nombre más corto: el mismo cargo puede confirmarse con otro.
   `sueltas`: lo que dice `cbSueltas`. */
function cbVigilancia(it, state, ahora){
  const filas=it.filas, u=filas[filas.length-1], nombres=filas.slice(-3).map(function(r){ return cbNombres(r.e); });
  const tiendas=Array.from(new Set(it.mkeys.map(cbNombre).concat(nombres.map(function(n){ return n[0]; })).filter(Boolean))), banco=Array.from(new Set(nombres.map(function(n){ return n[1]; }).filter(Boolean)));
  const suyas=new Set(filas.map(function(r){ return r.e; })), hoy=cbHoy(ahora), imp=u.amount, d=365.25/cbCadencia(it).n, por=new Map();
  const v={tiendas:tiendas,banco:banco,imp:imp}, del=(state.expenses||[]).filter(function(e){ return cbCargo(e)&&(cbCasa(tiendas,cbNombres(e)[0])||cbSuyo(v,e)); });
  const mas=del.filter(function(e){ return cbDeAlli(v,e)&&!suyas.has(e)&&csFirme(e)&&ahora-dateMs(e.date)<400*CB_DIA; });
  mas.forEach(function(e){ csPone(por,csCent(e.amount),dateMs(e.date)); });
  const otras=[]; por.forEach(function(l,c){
    l.sort(function(a,b){ return a-b; }); const g=l.slice(1).map(function(x,i){ return (x-l[i])/CB_DIA; }).sort(function(a,b){ return a-b; });
    if(g.length&&g[g.length>>1]>5) otras.push({c:c,u:l[l.length-1],g:Math.round(g[g.length>>1])});
  });
  // Dos iguales al mismo precio llegan juntas del calendario: cobra dos veces por periodo.
  const igual=filas.filter(function(r){ return csCent(r.amount)===csCent(imp); });
  if(igual.filter(function(r,i){ return i&&r.ms-igual[i-1].ms<d*CB_DIA*0.8; }).length>1) otras.push({c:csCent(imp),u:u.ms,g:Math.round(d)});
  const sueltas=cbSueltas(filas,mas.filter(function(e){ return cbCasa(tiendas,cbNombres(e)[0])===3; }),otras,Math.min(d,cbCadencia(it).min),ahora);
  return {id:"vg-"+uid(),nombre:it.nombre,cat:it.cat,per:it.per,tiendas:tiendas,banco:banco,imp:imp,desde:hoy,en:ahora,otras:otras,
    vistos:del.filter(function(e){ return !csFirme(e)||cbDia(e)>=hoy; }).map(cbHuella),sueltas:sueltas||undefined};
}
function cbHuella(e){ return {e:String(e.id||""),x:e.extId||null,f:cbDia(e),c:Math.round(e.amount*100)}; }
/* ¿Es `e` el cargo de esta huella? Por su id o por la referencia del banco, que solo vale cerca: hay quien repite la misma cada
   mes. Si aquella fila ya no está (el banco la cambió por la firme, o la del aviso del móvil por la suya), por importe y
   fecha; si está, son dos cargos. `dias`: lo que puede tardar en confirmarse, siempre menos que el cobro siguiente. */
function cbEs(h,e,hay,dias){
  if(h.e&&h.e===String(e.id)) return true;
  const lejos=Math.abs(Date.parse(cbDia(e))-Date.parse(h.f))/CB_DIA;
  if(h.x&&(h.x===e.extId||h.x===e.obPendingRef)&&lejos<=Math.max(6,dias*1.5)) return true;
  return !!hay&&!(h.e&&hay.has(h.e))&&Math.abs(Math.round(e.amount*100)-h.c)<=Math.max(50,h.c*0.02)&&lejos<=dias;
}
/* Qué es cada cargo de su comercio, por fecha: "si", "duda" (se parece y puede ser de otra), "hoy" (el día en que la marcó: no
   se sabe si fue antes de darla de baja) o nada. Las otras gastan un cargo suyo por periodo: el segundo ya no se explica con ellas. */
function cbClases(v,suyos){
  const ult=(v.otras||[]).map(function(o){ return {c:o.c,u:o.u,g:o.g*0.8*CB_DIA}; });
  return suyos.map(function(e){
    const c=Math.round(e.amount*100), como=cbSuyo(v,e), o=cbDeAlli(v,e)&&ult.find(function(o){ return o.c===c; });
    if(o){ const ms=dateMs(e.date); if(ms-o.u>=o.g){ o.u=ms; return null; } return como&&{e:e,como:"duda"}; }
    return como&&{e:e,como:como==="si"&&cbDia(e)===v.desde?"hoy":como};
  }).filter(Boolean);
}
/* Los cargos por los que hay que avisar AHORA, cada uno una vez. Solo los firmes y desde el día de la marca. Una huella tapa un solo
   cargo, y el sello de lo avisado vale para toda vigilancia de ese comercio: marcada en dos móviles hay dos, y avisaba dos veces. */
function cbNuevos(state){
  const vigila=(state.subsVigila||[]).filter(function(v){ return v&&v.id&&v.desde&&Array.isArray(v.tiendas); });
  if(!vigila.length) return [];
  const desde=vigila.reduce(function(a,v){ return v.desde<a?v.desde:a; },vigila[0].desde), del=expenseDeletedSet(state), hay=new Set(), van=[];
  (state.expenses||[]).forEach(function(e){
    if(!e) return; if(e.id) hay.add(String(e.id));
    if(cbCargo(e)&&!e.obPending&&cbDia(e)>=desde&&!expenseIsTombstoned(e,del)) van.push(e);
  });
  const out=[], dichos=new Map();
  vigila.forEach(function(v){
    const es=function(k){ return cbCasa(v.tiendas,k)||cbCasa(v.banco,k); }, sem=v.per==="semana";
    const huellas=(v.vistos||[]).map(function(h){ return {h:h,d:sem?5:14}; }).concat((state.subsAvisado||[]).filter(function(a){ return a&&(a.t||[]).some(es); }).map(function(h){ return {h:h,d:sem?5:7}; }));
    const suyos=van.filter(function(e){ return cbDia(e)>=v.desde&&cbNombres(e).some(es); }).sort(function(a,b){ return dateMs(a.date)-dateMs(b.date); });
    const usada=new Set(), libre=function(hay){ return function(x){ const i=huellas.findIndex(function(y,n){ return !usada.has(n)&&cbEs(y.h,x.e,hay,y.d); }); if(i>=0) usada.add(i); return i<0; }; };
    // Primero las que se reconocen por su id: si no, un cargo parecido gastaba la huella de otro.
    cbClases(v,suyos).filter(libre(null)).filter(libre(hay)).forEach(function(x){
      const e=x.e, n=cbNombres(e), y=dichos.get(e);
      // Marcadas las dos de la misma empresa, cada cargo es de la suya: si una lo sabe, manda sobre la que duda.
      if(y){ if(x.como==="si"&&y.como!=="si"){ y.v=v; y.como="si"; } return; }
      // El banco puede repetir la referencia el mismo día: el segundo lleva su número, o su sello sería el del primero.
      const igual=e.extId?van.filter(function(o){ return o.extId===e.extId&&cbDia(o)===cbDia(e)&&String(o.id)<String(e.id)&&cbNombres(o)[0]===n[0]; }).length:0;
      const z={v:v,e:e,como:x.como,sello:Object.assign({id:"av|"+n[0]+"|"+cbDia(e)+"|"+(e.extId||e.id)+(igual?"|"+(igual+1):""),t:n},cbHuella(e))};
      dichos.set(e,z); out.push(z);
    });
  });
  return out;
}

/* ---- 3. Dónde se dan de baja ----
   Solo direcciones oficiales. La prueba no es que respondan (casi todas llevan a la entrada igual con una ruta inventada): es la
   página de AYUDA del propio servicio que las enlaza para cancelar, leída el `f` de su fila y apuntada a su lado; donde pone
   «ayuda», la fila es esa página. Amazon, HBO Max, DAZN, Movistar Plus+, Audible, Canva, Adobe y Crunchyroll, sin esa prueba, se quedan
   fuera. La primera que casa manda: lo cobrado por Google o Apple con su nombre se cancela en su servicio. */
const CB_BAJAS=[
  {re:/netflix/, url:"https://www.netflix.com/cancelplan", f:"2026-12-24"}, // help.netflix.com/es-es/node/407
  {re:/spotify/, url:"https://www.spotify.com/account/subscription/manage/", f:"2026-12-24"}, // support.spotify.com/es/article/cancel-premium
  {re:/disney ?(\+|plus)/, url:"https://help.disneyplus.com/es/article/disneyplus-cancel", f:"2026-12-24"}, // ayuda; sale en help.disneyplus.com/csp/region-sitemap?country=ES
  {re:/youtube/, url:"https://www.youtube.com/paid_memberships", f:"2026-12-24"}, // support.google.com/youtube/answer/6308278
  {re:/google one|google storage/, url:"https://support.google.com/googleone/answer/9056360?hl=es", f:"2026-12-24"}, // ayuda
  {re:/google play/, url:"https://play.google.com/store/account/subscriptions", f:"2026-12-24"}, // support.google.com/googleplay/answer/7018481
  {re:/apple\.com\/bill|itunes|icloud|apple (music|tv|one|arcade)/, url:"https://account.apple.com/account/manage/section/subscriptions", f:"2026-12-24"}, // support.apple.com/es-es/118428
  {re:/microsoft 365|office 365|microsoft\*365/, url:"https://account.microsoft.com/services/microsoft365", f:"2026-12-24"}, // support.microsoft.com/es-es/accounts-billing/subscriptions/cancel-a-microsoft-365-subscription
  {re:/playstation|ps plus/, url:"https://www.playstation.com/es-es/support/store/cancel-ps-store-subscription/", f:"2026-12-24"}, // ayuda
  {re:/chatgpt|openai/, url:"https://help.openai.com/es-es/articles/7232927-canceling-your-chatgpt-subscription", f:"2026-12-24"}, // ayuda
  {re:/claude\.ai|anthropic/, url:"https://claude.ai/settings/billing", f:"2026-12-24"}, // support.claude.com/en/articles/8325617
  {re:/dropbox/, url:"https://www.dropbox.com/account/billing", f:"2026-12-24"}, // help.dropbox.com/es-es/plans/downgrade-dropbox-individual-plans
  {re:/deezer/, url:"https://support.deezer.com/hc/es/articles/214349245", f:"2026-12-24"}, // ayuda
  {re:/filmin/, url:"https://ayuda.filmin.es/es/support/solutions/articles/47001259971", f:"2026-12-24"} // ayuda
];
function cbPagina(nombres){ return CB_BAJAS.find(function(b){ return nombres.some(function(n){ return b.re.test(catKey(n)); }); })||null; }

/* ---- El aviso ----
   Lo llama App con algo vigilado y la nube ya leída. Uno por pasada: guardar su sello cambia el estado y trae la siguiente.
   Sale por las notificaciones y también en pantalla: en Android, sin el permiso, la notificación se da por enseñada. */
const _cbYa=new Set();
function cbAvisa(state,o){
  const x=cbNuevos(state).find(function(x){ return !_cbYa.has(x.sello.id); }); if(!x) return false;
  _cbYa.add(x.sello.id);
  const txt=function(){ return tf(x.como==="si"?"cb_av_b":x.como==="hoy"?"cb_av_h":"cb_av_d",{n:x.v.nombre,x:eur(x.e.amount)}); };
  if(o.nat&&o.nat.showNotification){
    try{ Promise.resolve(o.nat.showNotification({title:t(x.como==="si"?"cb_av_t":"cb_av_t2"),body:txt(),gotoTarget:"exp|"+x.e.amount+"|"+(x.e.merchant||x.v.nombre),tag:"vuelve-"+x.sello.id})).catch(function(){}); }catch(e){}
  }
  o.toast(txt);
  o.set(function(s){ const l=s.subsAvisado||[]; return l.some(function(a){ return a&&a.id===x.sello.id; })?s:Object.assign({},s,{subsAvisado:l.concat([x.sello])}); });
  return true;
}
/* LAS HOJAS de «Ver cuáles han subido»: marcar, su página de baja y lo que se vigila. Van detrás de chat-bajas.js en el mismo
   fichero publicado y se abren con `MC_CHAT.hoja`: atrás, tirar, la X y el velo son del chat. */
(function(){
  var css=document.createElement("style");
  css.textContent='.cb{padding:0 0 4px;}'+
    '.cb-h{padding-right:40px;}.cb-h h2{font-size:22px;font-weight:560;line-height:1.25;letter-spacing:-.2px;margin:0;}'+
    '.cb-h p{font-size:14px;line-height:1.4;color:var(--muted);margin:3px 0 0;text-wrap:pretty;}'+
    '.cb-l{margin:8px 0 12px;}'+
    /* Lo que se anima al marcar tiene su capa desde que se pinta: si nacía con la animación y moría al acabar, en Android podía faltar un
       cuadro (lo mismo que el velo de las hojas). La fila ya no se encoge con animación al tocarla: lo hace sin ella. */
    '.cb-f{display:flex;align-items:center;gap:12px;width:100%;min-height:68px;padding:10px 0;border-top:1px solid var(--line);text-align:left;}'+
    '.cb-t svg,.cb-i::before,.cb-i::after{will-change:transform,opacity;}'+
    '.cb-f:first-child{border-top:0;}.cb-f:active{transform:scale(.99);}'+
    '.cb-mas{width:42px;height:42px;border-radius:11.5px;display:grid;place-items:center;font-size:14px;font-weight:750;color:var(--muted);box-shadow:inset 0 0 0 1px var(--line);}'+
    '.cb-n{flex:1;min-width:0;font-weight:700;font-size:15px;line-height:1.3;overflow-wrap:anywhere;}'+
    '.cb-n span{display:block;font-size:12.5px;font-weight:500;color:var(--muted);margin-top:2px;overflow-wrap:normal;}.cb-n b{color:var(--text);font-weight:750;white-space:nowrap;}'+
    '.cb-t{width:28px;height:28px;border-radius:9px;border:2px solid var(--muted);flex:none;display:grid;place-items:center;margin-right:2px;}'+
    '.cb-t svg{width:17px;height:17px;fill:none;stroke:var(--on-mint);stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round;opacity:0;transform:scale(.5);transition:transform .2s cubic-bezier(.3,.9,.3,1),opacity .12s;}'+
    '[aria-checked=true]>.cb-t{background:var(--mint);border-color:var(--mint);}[aria-checked=true]>.cb-t svg{opacity:1;transform:none;}'+
    '.cb .btn{width:100%;min-height:50px;font-size:15px;font-weight:750;line-height:1.25;margin:0;text-align:center;}'+
    '.cb-q{min-height:50px;display:flex;flex-direction:column;justify-content:center;}.cb-nada{margin:0;text-align:center;font-size:15px;font-weight:600;line-height:1.25;color:var(--muted);}'+
    '.cb-pie{display:flex;align-items:center;justify-content:center;gap:5px;font-size:11.5px;font-weight:550;line-height:1.35;color:var(--muted);margin-top:10px;}'+
    '.cb-pie svg{width:11px;height:13px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;}'+
    '.cb-b{padding:14px;border-radius:20px;border:1px solid var(--line);background:var(--surface);margin-top:10px;}.cb-b+.btn{margin-top:14px;}'+
    '.cb-bh{display:flex;align-items:center;gap:12px;}'+
    '.cb .btn.cb-web{margin-top:12px;min-height:46px;background:var(--surface-2);border:1px solid var(--line);color:var(--mint-hi);text-decoration:none;}'+
    '.cb-web svg{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;}'+
    '.cb-sinweb{font-size:13.5px;line-height:1.4;color:var(--muted);margin:10px 0 0;}'+
    '.cb-v{padding:0;display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:48px;margin:6px 0 -6px;font-size:14.5px;font-weight:650;line-height:1.3;text-align:left;}'+
    '.cb-i{position:relative;width:48px;height:28px;border-radius:14px;background:color-mix(in srgb,var(--muted) 55%,var(--surface));flex:none;}'+
    '.cb-i::before{content:"";position:absolute;inset:0;border-radius:14px;background:var(--mint);opacity:0;transition:opacity .2s;}'+
    '.cb-i::after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .2s cubic-bezier(.3,.9,.3,1);}'+
    '[aria-checked=true]>.cb-i::before{opacity:1;}[aria-checked=true]>.cb-i::after{transform:translateX(20px);}'+
    '.cb-otra{font-size:15px;font-weight:700;margin:20px 0 0;}'+
    '@media (prefers-reduced-motion:reduce){.cb *{transition:none!important;}}html.reduce-motion .cb *{transition:none!important;}';
  document.head.appendChild(css);
  var h=React.createElement;
  function num(n){ return t("cb_nums").split("|")[n-2]||String(n); }
  function lista(l){ return l.length<2?l.join(""):l.slice(0,-1).join(", ")+t("cb_y")+l[l.length-1]; }
  function fuerte(s){ return s.split("**").map(function(x,i){ return i%2?h("b",{key:i},x):x; }); }
  // El mismo logo que en Suscripciones. Con su propio hook: si la tabla de marcas llega con la hoja abierta, se repinta solo el icono.
  function Icono(p){ useMarcas(); return h(IconoDe,p); }
  function icono(x){ return h(Icono,{nombre:x.nombre,cat:x.cat,size:42}); }
  // Tres sitios como mucho: con más, el último dice cuántas faltan (el nombre de todas va al lado).
  function iconos(l){ return l.length<4?l.map(icono):l.slice(0,2).map(icono).concat(h("span",{className:"cb-mas"},"+"+(l.length-2))); }
  function periodo(x){ return (x.per==="semana"?t("cb_p_semana"):x.cada===1?"":x.cada===12?t("cb_p_anio"):x.cada===2?t("cb_p_dos"):x.cada?tf("cb_p_cada",{n:num(x.cada)}):t("cb_p_vez"))+(x.parte?t("cb_p_parte"):""); }
  function cabeza(a,b){ return h("div",{className:"cb-h"},h("h2",{className:"serif"},a),h("p",null,b)); }
  function inter(si,fn,txt,id){ return h("button",{type:"button",className:"cb-v",role:"switch","aria-checked":si,onClick:fn,"data-testid":id},txt,h("i",{className:"cb-i","aria-hidden":true})); }
  function modelo(s){ return window.calSubsModelo(s,detectSubscriptions(s.expenses)); }
  function pon(clave,fn){ MC_ASIST.set(function(s){ var x={}; x[clave]=fn(s[clave]||[],s); return Object.assign({},s,x); }); }

  // Marcada en dos móviles son dos filas y una sola cosa: se enseña una vez y se quitan las dos.
  function cbMisma(a,b){ return !!a&&!!b&&(a.id===b.id||a.per===b.per&&a.imp===b.imp&&(a.tiendas||[]).some(function(k){ return (b.tiendas||[]).indexOf(k)>=0; })); }

  /* Lo que se vigila, con su interruptor. Apagado se quita al momento; mientras la hoja sigue abierta se puede volver a poner. */
  function Vigiladas(){
    var filas=React.useState(function(){ return (MC_CHAT.estado().subsVigila||[]).filter(function(v,i,l){ return v&&v.id&&l.findIndex(function(o){ return cbMisma(o,v); })===i; }); })[0];
    var x=React.useState({}), fuera=x[0], ponFuera=x[1];
    var cambia=function(v){
      var q=!fuera[v.id]; ponFuera(Object.assign({},fuera,(function(o){ o[v.id]=q; return o; })({})));
      pon("subsVigila",function(l){ var n=l.filter(function(o){ return !cbMisma(o,v); }); return q?n:n.concat([v]); });
    };
    return filas.map(function(v){
      var f=parseDate(v.desde);
      return h("div",{className:"cb-b",key:v.id},h("div",{className:"cb-bh"},icono(v),h("span",{className:"cb-n"},v.nombre,h("span",null,tf("cb_vdesde",{d:f.getDate()+" "+monthShort(f.getMonth())})))),
        inter(!fuera[v.id],function(){ cambia(v); },t("cb_aviso"),"cb-sigue"));
    });
  }
  function HojaVigila(){ return h("div",{className:"cb","data-testid":"cb-vigila"},cabeza(t("cb_vt"),t("cb_vsub")),h(Vigiladas)); }

  function Hoja(p){
    var l=p.subidas, a=React.useState([]), sel=a[0], ponSel=a[1], b=React.useState(false), baja=b[0], ponBaja=b[1], c=React.useState([]), sin=c[0], ponSin=c[1], raiz=React.useRef(null);
    var marcadas=l.filter(function(x){ return sel.indexOf(x.key)>=0; }), n=marcadas.length;
    var alterna=function(v,k){ return v.indexOf(k)>=0?v.filter(function(o){ return o!==k; }):v.concat([k]); };
    // El segundo paso empieza por arriba, y el lector de pantalla con él.
    React.useLayoutEffect(function(){
      if(!baja||!raiz.current) return; var e=raiz.current; e.focus({preventScroll:true});
      for(;e;e=e.parentElement) if(e.scrollTop) e.scrollTop=0;
    },[baja]);
    if(!baja) return h("div",{className:"cb","data-testid":"cb-sube"},
      cabeza(l.length===1?t("cb_t1"):tf("cb_tn",{n:num(l.length)}),tf(l.length===1?"cb_sub1":"cb_sub",{x:eur(cbSuma(l,"mas"))})),
      h("div",{className:"cb-l"},l.map(function(x){
        return h("button",{key:x.key,type:"button",className:"cb-f",role:"checkbox","aria-checked":sel.indexOf(x.key)>=0,onClick:function(){
          var v=alterna(sel,x.key); ponSel(v); MC_CHAT.gesto(v.length===l.length?"contenta":"");
        }},icono(x),h("span",{className:"cb-n"},x.nombre,h("span",{className:"num"},fuerte(tf("cb_fila",{a:eur(x.de),b:eur(x.a),p:periodo(x),m:monthLong(csAM(x.desde).m-1)}).replace(/des de (?=[ao])/,"des d'")))),
          h("span",{className:"cb-t","aria-hidden":true},h("svg",{viewBox:"0 0 24 24"},h("path",{d:"M5 12.5l4.5 4.5L19 7.5"}))));
      })),
      /* Sin nada marcado es una frase y no un botón: parecía pulsable y tocarlo no hacía nada (vídeo del 28/12/2026). Mide lo mismo que el
         botón que la sustituye, así que marcar no mueve nada. `aria-live` en la caja: el lector dice el botón cuando aparece. */
      h("div",{className:"cb-q","aria-live":"polite"},n?h("button",{type:"button",className:"btn btn-primary","data-testid":"cb-quitar",onClick:function(){ MC_CHAT.gesto(""); ponBaja(true); }},
        tf("cb_quitar",{n:n,x:eur(cbSuma(marcadas,"mes"))})):h("p",{className:"cb-nada","data-testid":"cb-nada"},t(l.length===1?"cb_nada1":"cb_nada"))),
      h("div",{className:"cb-pie"},h("svg",{viewBox:"0 0 11 13","aria-hidden":true},h("rect",{x:1,y:1,width:9,height:11,rx:2}),h("path",{d:"M4.4 9.8h2.2"})),t("cb_calc")),
      p.vigila&&h("div",{className:"cb-otra"},t("cb_vt")),p.vigila&&h(Vigiladas));

    var webs=marcadas.map(function(x){ return cbPagina([x.nombre].concat(x.item.mkeys)); });
    var vig=marcadas.filter(function(x){ return x.vg.tiendas.length&&sin.indexOf(x.key)<0; }), m=vig.length, puede=marcadas.some(function(x){ return x.vg.tiendas.length; });
    return h("div",{className:"cb",ref:raiz,tabIndex:-1,style:{outline:"none"},"data-testid":"cb-baja"},
      cabeza(t(n===1?"cb_b1":"cb_bn"),t(!puede?"cb_bsub_sv":webs.some(Boolean)?"cb_bsub":"cb_bsub_no")),
      marcadas.map(function(x,i){
        return h("div",{className:"cb-b",key:x.key},h("div",{className:"cb-bh"},icono(x),h("span",{className:"cb-n"},x.nombre,h("span",{className:"num"},tf("cb_mes",{x:eur(x.mes/100)})))),
          webs[i]?h("a",{className:"btn cb-web",href:webs[i].url,target:"_blank",rel:"noopener noreferrer"},t("cb_abre"),h("svg",{viewBox:"0 0 24 24","aria-hidden":true},h("path",{d:"M9 5h10v10M19 5L6 18"})))
            :h("p",{className:"cb-sinweb"},t("cb_web")),
          x.vg.tiendas.length?inter(sin.indexOf(x.key)<0,function(){ ponSin(alterna(sin,x.key)); },t("cb_aviso"),"cb-vigila-una")
            :h("p",{className:"cb-sinweb"},t("cb_sinaviso")));
      }),
      h("button",{type:"button",className:"btn btn-primary","data-testid":"cb-listo",onClick:function(){ p.listo(marcadas,vig); }},
        m===0?t("cb_l0"):m===1?t("cb_l1"):tf(m===n?"cb_lt":"cb_ln",{n:num(m)})));
  }

  function guarda(vig){
    var ahora=Date.now(), s=MC_CHAT.estado(), filas=vig.map(function(x){ return {it:x.item,fila:cbVigilancia(x.item,s,ahora)}; });
    // Marcada a la vez en otro móvil no se apunta dos veces.
    pon("subsVigila",function(l){ return l.concat(filas.filter(function(f){ return !cbVigilada(f.it,l); }).map(function(f){ return f.fila; })); });
    // El permiso de avisar se pide ahora, que es cuando se entiende para qué.
    try{ var nat=natPlugin(); if(nat&&nat.ensureNotifPerm) Promise.resolve(nat.ensureNotifPerm()).catch(function(){}); }catch(e){}
  }
  // El chat se coloca en la última pregunta, que aquí queda muy arriba: lo que se acaba de poner en vigilancia no se veía.
  function baja(){ setTimeout(function(){ var l=document.querySelector(".ch-log"), r=l&&l.querySelectorAll(".ch-resp"), u=r&&r[r.length-1]; if(u) l.scrollTo({top:Math.max(0,u.offsetTop-16),behavior:mcReduced()?"auto":"smooth"}); },120); }
  function abreVigila(){ MC_CHAT.hoja(function(){ return h(HojaVigila); },640); }
  function abre(){
    // Se calcula al tocar: entre la respuesta y el toque pudo entrar un cobro o quitarse una.
    var s=MC_CHAT.estado(), l=cbSubidas(modelo(s),s.subsVigila); if(!l.length) return;
    l.forEach(function(x){ x.vg=cbVigilancia(x.item,s,Date.now()); });
    var hoja=MC_CHAT.hoja(function(cierra){
      return h(Hoja,{subidas:l,vigila:(s.subsVigila||[]).length>0,listo:function(marcadas,vig){
        var n=vig.length, q=n?vig:marcadas, nombres=lista(q.map(function(x){ return x.nombre; }));
        if(n) guarda(vig);
        (cierra||hoja.cierra)();
        MC_CHAT.di(Object.assign({estado:t(n?"cb_yo":"cb_sin"),gesto:n?"contenta":"",tarjeta:{iconos:n?iconos(vig):null,titulo:n?tf("cb_en",{n:n}):t("cb_sin"),nota:tf(n===0?"cb_c0":n===1?"cb_c1":"cb_cn",{x:nombres}),
          botones:n?[{texto:t("cb_vigilo"),fn:abreVigila}]:[]}},cmOfrece(cbSuma(marcadas,"mes"),n))); baja();
      }});
    },640);
  }
  // Los botones que tocan ahora: el de las que han subido o, si no hay ninguna, el de lo que se vigila.
  window.cbBotones=function(){
    var s=MC_CHAT.estado(); if(!s) return [];
    var l=cbSubidas(modelo(s),s.subsVigila);
    return l.length?[{texto:t("cb_ver"),fn:abre,principal:true,puntos:function(r){
      var cat=r.datos&&r.datos.id;
      /* En la tarjeta de una categoría, solo si ha subido alguna de ella: en la del súper abría una suscripción de otra categoría que subía
         céntimos y no explicaba nada (vídeo del 28/12/2026). A los gastos de esa categoría y ese mes no lleva ninguna puerta todavía, así
         que sin botón (`false`: la puerta no lo pone). Sin categoría, «cuáles» parecería hablar de la tarjeta: dice «suscripciones». */
      if(cat!=null&&!cbDeAqui(l,cat).length) return false;
      if(cat==null) this.texto=t("cb_ver_s");
      cbPuntos(r.tarjeta,r.datos,l);
    }}]:(s.subsVigila||[]).length?[{texto:t("cb_vigilo"),fn:abreVigila}]:[];
  };
})();
/* QUÉ HACER CON LO QUE SE AHORRA: «A una meta», «A la despensa» o nada. Va detrás de chat-bajas-hoja.js en el mismo fichero publicado.
   Aquí no se mueve dinero: lo único que se guarda es una meta (`metaCrear`, la misma de Plan), al tocar su botón, y se puede deshacer.
   «A la despensa» es dejarlo sin gastar y no cambia ningún dato: la despensa sale de sus cuentas (planReparto), aquí no se le suma.
   Las cuentas, en céntimos. */
/* La meta que sale de apartar `v` céntimos durante `m` meses. Sin fecha límite: Plan ya dice en qué mes se llega con ese ritmo, y con
   ella diría «vas tarde» al primer mes sin apartar. */
function cmMeta(v,m){ return metaNueva({target:v*m/100,monthly:v/100}); }
/* Deshacer quita esa meta y nada más. Si después se le aportó, se editó o reserva dinero cada mes, ya es suya y se queda: devuelve null. */
function cmQuitaMeta(s,g){
  var x=(s.goals||[]).find(function(o){ return o.id===g.id; });
  if(!x) return s;
  if(["name","emoji","target","saved","deadline","monthly","done"].some(function(k){ return (x[k]||null)!==(g[k]||null); })||metaTieneAportes(s,g.id)||metaTieneRegla(s,g.id)) return null;
  return goalSyncQuita(s,g.id);
}
(function(){
  var css=document.createElement("style");
  css.textContent='.ch-tarj:has(>.cm-monton){container-type:inline-size;}'+
    '.cm-monton{position:absolute;right:14px;top:46px;width:101px;height:64px;pointer-events:none;}'+
    // Con la letra grande no cabe al lado de la cifra: va sobre las barras bajas, que dejan ese sitio libre.
    '@container (max-width:290px){.cm-monton{position:relative;right:auto;top:0;left:4px;height:0;}.cm-monton::after{display:none;}}'+
    '.cm-monton::after{content:"";position:absolute;left:-5px;right:-5px;bottom:-2px;height:2px;border-radius:2px;background:var(--line);}'+
    '.cm-monton img,.cm-bell{position:absolute;left:0;top:0;width:21px;height:29px;}.cm-monton img{opacity:0;}'+
    '.cm{text-align:center;}.cm-escena{position:relative;height:206px;margin:6px 0 0;}'+
    '.cm-suelo{position:absolute;left:0;right:0;bottom:0;height:22px;border-top:1.5px solid var(--line);background:linear-gradient(180deg,color-mix(in srgb,var(--line) 45%,transparent),transparent);}'+
    '.cm-ella{position:absolute;left:50%;margin-left:-10px;bottom:12px;width:156px;height:156px;}'+
    '.cm-tronco{position:absolute;left:50%;margin-left:max(-154px,calc(-50% - 8px));bottom:15px;width:92px;height:92px;transform-origin:50% 100%;}.cm-tronco svg{display:block;width:92px;height:92px;}'+
    '.cm-hueco{position:absolute;left:26px;top:31.5px;width:40px;height:37px;border-radius:50%;overflow:hidden;}.cm-lleno{position:absolute;inset:0;transform:translateY(38px);}.cm-lleno img{position:absolute;left:0;top:0;width:15px;height:21px;}'+
    '.cm h2{font-size:24px;font-weight:560;line-height:1.25;margin:20px 0 0;text-wrap:balance;}.cm p{font-size:15px;font-weight:600;line-height:1.4;margin:4px 0 0;text-wrap:balance;}.cm p+p{font-size:13.5px;font-weight:500;color:var(--muted);}'+
    '.cm .btn{width:100%;min-height:50px;font-size:15px;margin:10px 0 0;}.cm p+.btn{margin-top:14px;}'+
    // El sitio y el pico del globito son los de Inicio; el texto cambia y con Enorme puede no caber en una línea.
    '.globito.cm-globo{max-width:calc(100% - 4px);overflow:hidden;text-overflow:ellipsis;}.globito.cm-globo::before{display:none;}';
  document.head.appendChild(css);
  var h=React.createElement, TRONCO='<svg viewBox="0 0 92 92"><path d="M10 14C8 40 10 62 2 88q-1 3 3 3h82q4 0 3-3C82 62 84 40 82 14z" fill="#7B4A27"/><path d="M58 14h24c2 26 0 48 8 74q1 3-3 3H60c6-24 4-50-2-77z" fill="#5E3719"/><path d="M16 34c1 18 0 32-4 48M74 40c0 16 2 28 5 42" fill="none" stroke="#4A2A12" stroke-width="2" stroke-linecap="round"/><ellipse cx="46" cy="14" rx="36" ry="9.5" fill="#D9A066"/><ellipse cx="46" cy="14" rx="25" ry="6.2" fill="none" stroke="#B57B42" stroke-width="1.6"/><ellipse cx="46" cy="14" rx="13" ry="3.2" fill="none" stroke="#B57B42" stroke-width="1.6"/><ellipse cx="46" cy="49" rx="24" ry="22" fill="#A8683A"/><ellipse cx="46" cy="50" rx="20" ry="18.5" fill="#1B0D06"/></svg>';
  function negrita(s){ return s.split("**").map(function(x,i){ return i%2?{b:x}:x; }); }
  function junta(v,m){ return m===1?tf("cm_en1",{x:eur(v/100)}):tf("cm_en",{n:m,x:eur(v*m/100)}); }
  function doce(){ return Array.from({length:12},function(_,k){ return k; }); }
  // De quién es la cartera que se ve. Se apunta al ofrecer y se mira al guardar: lo elegido en una no se escribe en otra.
  function quien(){ return mcStateKey()+"|"+(mcMiUid?mcDataUidDe(mcMiUid)||"":""); }

  /* El montón: filas de 5, 4 y 3, cada una en los huecos de la de abajo. k-ésima bellota: [x, y, giro]. */
  function pila(k,px,py){ var f=k<5?0:k<9?1:2, i=k-[0,5,9][f]; return [(i+f/2)*px,-f*py,[-9,6,-4,10,-7,5,-10,8,-3,7,-6,4][(f*5+i)%12]]; }
  function Monton(p){
    var ref=React.useRef(null), antes=React.useRef(null);
    React.useLayoutEffect(function(){
      var de=antes.current, n=p.n; antes.current=n;
      [].forEach.call(ref.current.children,function(im,k){
        var q=pila(k,20,17), P=function(x,y,r){ return "translate("+(q[0]+x)+"px,"+(35+q[1]+y)+"px) rotate("+(q[2]+(r||0))+"deg)"; };
        var esta=k<n, estaba=de!=null&&k<de;
        im.style.transform=P(0,0); im.style.opacity=esta?1:0;
        if(esta===estaba||mcReduced()||!im.animate) return;
        im.getAnimations().forEach(function(a){ a.cancel(); });
        if(esta) im.animate([{opacity:0,transform:P(-58,-34,-40)},{opacity:1,transform:P(-50,-28,-30),offset:.14},{opacity:1,transform:P(0,4),offset:.62},{opacity:1,transform:P(0,-3),offset:.78},{opacity:1,transform:P(0,0)}],
          {duration:400,delay:(de==null?260:0)+(k-(de||0))*36,easing:"ease-in-out",fill:"backwards"});
        else im.animate([{opacity:1,transform:P(0,0)},{opacity:0,transform:P(0,12,-14)}],{duration:140,delay:(de-1-k)*16,easing:"ease-in",fill:"backwards"});
      });
    },[p.n]);
    return h("div",{ref:ref,className:"cm-monton","aria-hidden":"true"},doce().map(function(k){ return h("img",{key:k,alt:"",src:"bellota.webp"}); }));
  }

  /* El final: las bellotas saltan de la tarjeta al suelo y ella las guarda una a una en el tronco. Lo guardado ya está guardado cuando
     esto empieza: si se corta a medias no se pierde nada. */
  function escena(raiz,ella,capa,n,delMonton){
    // Sin montón (la despensa no tiene tarjeta) caen de arriba. El de una meta mirada antes sigue en el hilo y no es de estas.
    var suelo=raiz.querySelector(".cm-escena"), tronco=raiz.querySelector(".cm-tronco"), lleno=raiz.querySelector(".cm-lleno"), monton=delMonton&&[].slice.call(document.querySelectorAll(".cm-monton")).pop();
    var vivo=function(){ return raiz.isConnected&&suelo.contains(ella.caja); }, pausa=function(ms){ return new Promise(function(ok){ setTimeout(ok,ms); }); };
    var llena=function(u,ms){
      var a=lleno.style.transform||"translateY(38px)", b="translateY("+(38-38*u).toFixed(1)+"px)";
      lleno.style.transform=b; if(ms&&lleno.animate) lleno.animate([{transform:a},{transform:b}],{duration:ms,easing:"ease-out"});
    };
    var acaba=function(){ if(vivo()){ ella.gesto("contenta"); if(!mcReduced()) ella.menea(); } };
    if(mcReduced()||!lleno.animate){ llena(1,0); acaba(); return; }
    var R=capa.getBoundingClientRect(), z=R.width/capa.offsetWidth||1, S=suelo.getBoundingClientRect(), cx=suelo.offsetWidth/2, ex=(S.left-R.left)/z, ey=(S.top-R.top)/z;
    // Sube `p` por encima del punto más alto y cae; de `a` a `b` ([x, y, giro]) en 13 fotogramas.
    var salto=function(im,a,b,ms,delay,p,al){
      var D=b[1]-a[1], H=Math.max(0,-D)+p, v=2*H+2*Math.sqrt(H*(H+D)), K=[], i, u;
      for(i=0;i<13;i++){ u=i/12; K.push({transform:"translate("+(a[0]+(b[0]-a[0])*u).toFixed(1)+"px,"+(a[1]-v*u+(D+v)*u*u).toFixed(1)+"px) rotate("+(a[2]+(b[2]-a[2])*u).toFixed(1)+"deg) scale("+(al?1-.28*u:1).toFixed(2)+")",opacity:al&&u>.86?0:1}); }
      im.style.transform=K[12].transform; im.style.opacity=K[12].opacity;
      return im.animate(K,{duration:ms,delay:delay,fill:"backwards"}).finished.catch(function(){});
    };
    var cae=doce().slice(0,n).map(function(k){
      var im=document.createElement("img"), q=pila(k,13.5,12), b=n===1?[cx-24,161,8]:[cx-62+q[0],161+q[1],q[2]], de=monton&&monton.children[k], r=de&&de.getBoundingClientRect();
      var a=r&&r.width?[(r.left+r.width/2-R.left)/z-10.5,(r.top+r.height/2-R.top)/z-14.5,q[2]]:[ex+b[0],ey-40,q[2]];
      im.className="cm-bell"; im.alt=""; im.src="bellota.webp"; capa.appendChild(im);
      return {im:im,b:b,fin:salto(im,a,[ex+b[0],ey+b[1],b[2]],420,90+k*24,26).then(function(){
        // Ya en el suelo es parte de la hoja: si se tira de ella, baja con ella.
        if(!raiz.isConnected) return im.remove();
        suelo.appendChild(im); im.style.transform="translate("+b[0]+"px,"+b[1]+"px) rotate("+b[2]+"deg)";
      })};
    });
    if(monton) monton.style.visibility="hidden";
    Promise.all(cae.map(function(x){ return x.fin; })).then(function(){
      if(monton) monton.style.visibility="";
      return vivo()&&ella.guarda(1,240);
    }).then(function(){ return pausa(200); }).then(function(){
      var paso=n>6?88:120, dentro=0, abajo=true, agacha=n>2&&setInterval(function(){ if(!vivo()) return clearInterval(agacha); abajo=!abajo; ella.guarda(abajo?1:.45,180); },190);
      return Promise.all(cae.slice().reverse().map(function(x,j){
        return pausa(j*paso).then(function(){
          if(!vivo()) return;
          return salto(x.im,x.b,[tronco.offsetLeft+36,133-28,x.b[2]-60],330,0,26,true).then(function(){
            x.im.remove(); llena(++dentro/n,160);
            tronco.animate([{transform:"none"},{transform:"scale(1.02,.975)"},{transform:"none"}],{duration:130,easing:"ease-in-out"});
          });
        });
      })).then(function(){ if(agacha) clearInterval(agacha); });
    }).then(function(){ return vivo()&&ella.guarda(0,220); }).then(acaba);
  }
  function Final(p){
    // Sale debajo del dedo que acaba de tocar: el segundo toque de un doble toque no puede deshacer ni cerrar.
    var nace=React.useRef(Date.now()), tras=function(fn){ return function(){ if(Date.now()-nace.current>600) fn(); }; };
    return h("div",{className:"cm","data-testid":"cm-final"},
      h("div",{className:"cm-escena","aria-hidden":"true"},h("div",{className:"cm-suelo"}),
        h("div",{className:"cm-tronco"},h("div",{dangerouslySetInnerHTML:{__html:TRONCO}}),
          h("div",{className:"cm-hueco"},h("div",{className:"cm-lleno"},[[13,18,5],[1,17,-14],[25,17,12],[7,7,-6],[19,6,9]].slice(0,p.n).map(function(q,i){ return h("img",{key:i,alt:"",src:"bellota.webp",style:{transform:"translate("+q[0]+"px,"+q[1]+"px) rotate("+q[2]+"deg)"}}); })))),
        h("div",{className:"cm-ella"})),
      h("h2",{className:"serif"},p.titulo),h("p",{className:"num"},p.sub),p.vigila&&h("p",null,p.vigila),
      h("button",{type:"button",className:"btn btn-primary","data-testid":"cm-inicio",onClick:tras(p.inicio)},t("cm_inicio")),
      p.deshacer&&h("button",{type:"button",className:"btn btn-ghost","data-testid":"cm-deshacer",onClick:tras(p.deshacer)},t("f_undo")));
  }

  /* De vuelta en Inicio. Si se creó algo (`d`), su globito con lo hecho y, un momento después, el aviso con «Deshacer». Van en el DOM y
     no en React porque el chat que los pide ya no está. */
  var quitaAviso=null;
  function enInicio(d){
    if(quitaAviso) quitaAviso();
    var tab=document.querySelector('.botnav-tab[data-tour="inicio"]');
    if(tab&&!tab.classList.contains("active")) tab.click();
    if(!d) return;
    var cosas=[], relojes=[], luego=function(fn,ms){ relojes.push(setTimeout(fn,ms)); };
    var fin=quitaAviso=function(){ relojes.forEach(clearTimeout); cosas.forEach(function(e){ e.remove(); }); window.removeEventListener("mc-open-help",fin); if(quitaAviso===fin) quitaAviso=null; };
    window.addEventListener("mc-open-help",fin);
    var pon=function(texto,boton){
      var e=document.createElement("div"), s=document.createElement("span"); e.className="v4-undo-toast"; e.setAttribute("role","status"); e.setAttribute("data-testid","cm-aviso");
      s.textContent=texto; e.appendChild(s);
      if(boton){ var b=document.createElement("button"); b.type="button"; b.textContent=t("f_undo"); b.onclick=function(){ var r=d.deshace(); fin(); quitaAviso=fin; cosas=[pon(r.corto)]; relojes=[setTimeout(fin,r.ok?2600:5000)]; }; e.appendChild(b); }
      document.body.appendChild(e); cosas.push(e); return e;
    };
    luego(function(){
      var c=document.querySelector(".page-live .v4-inicio-head"); if(!c||c.querySelector(".globito")) return;
      var g=document.createElement("div"); g.className="globito cm-globo"; g.textContent=d.globo; g.setAttribute("data-testid","cm-globo"); c.appendChild(g); cosas.push(g);
    },420);
    luego(function(){ pon(d.titulo,true); },800); luego(fin,7800);
  }

  /* `x`, lo que se ahorra al mes en euros; `vig`, cuántas suscripciones se vigilan. Devuelve lo que se añade a la respuesta del chat, o
     nada si no hay dinero del que hablar. */
  window.cmOfrece=function(x,vig){
    var v=Math.round(x*100), de=quien(), carta=null, guardado=false;
    if(!(v>0)) return {};
    var puede=function(){ return !!MC_CHAT.estado()&&quien()===de; };
    var guarda=function(fn){ MC_ASIST.set(function(s){ return quien()===de&&fn(s)||s; }); };
    var chips=function(sin){
      // En el modo sencillo no hay metas a la vista: crear una sería dejarla donde no la va a encontrar. Y sin límite no hay despensa.
      var s=MC_CHAT.estado()||{}, no={meta:(s.settings||{}).simpleMode,desp:!(s.budget>0)};
      return [["meta",aMeta],["desp",aDespensa],["vivir",aVivir]].filter(function(c){ return c[0]!==sin&&!no[c[0]]; })
        .map(function(c){ return {texto:t("cm_"+c[0]),fn:c[1]}; });
    };
    // Una sola tarjeta con botón a la vez: es el mismo dinero, y la de antes no puede gastarlo otra vez.
    var ensena=function(tj){ if(carta) carta.botones=[]; carta=tj; return tj; };
    var noEs=function(){ if(carta) carta.botones=[]; return {estado:"",frase:t("cm_cuenta")}; };
    // El final, con lo que se dice en `f`; `inicio` y `deshacer`, sus botones.
    var final=function(f,inicio,deshacer){
      MC_CHAT.hoja(function(cierra){
        return h(Final,Object.assign({},f,{vigila:vig===1?t("cm_vig1"):vig>1?tf("cm_vign",{n:t("cb_nums").split("|")[vig-2]||vig}):null,
          inicio:function(){ MC_CHAT.cierra(); enInicio(inicio); },deshacer:deshacer&&function(){ deshacer(cierra); }}));
      },640,{en:".cm-ella",llega:function(ella,capa){ var e=ella.caja.closest(".cm"); if(e) escena(e,ella,capa,f.n,!!deshacer); }});
    };
    /* La meta ya está guardada: la tarjeta pasa a «Deshacer» y sale el final. `quita` deshace y dice cómo ha ido: {ok, corto, frase}. */
    var hecho=function(tj,r,f,quita){
      var ya=null, desde=Date.now();
      var deshace=function(){ if(ya) return ya; tj.botones=[]; ya=puede()?quita():{corto:t("cm_cuenta"),frase:t("cm_cuenta")}; return ya; };
      var enChat=function(){ var q=deshace(); return {yo:t("f_undo"),estado:q.ok?t("cm_fuera"):"",frase:q.frase,chips:q.ok?chips():null}; };
      r.chips=null; tj.botones=[{texto:t("f_undo"),fn:function(){ if(Date.now()-desde>600) return enChat(); }}];
      if(tj.barras) tj.barras.fijo=true;
      MC_CHAT.repinta(t("cm_hecho"));
      final(f,{titulo:f.titulo,globo:f.globo,deshace:deshace},function(cierra){ var q=enChat(); cierra(); MC_CHAT.di(q); });
    };

    function aMeta(){
      var m=12, hecha=false, tj={titulo:t("cm_nueva"),lado:tf("cb_mes",{x:eur(v/100)}),nota:t("cm_nota"),
        extra:function(i){ return h(Monton,{n:i+1}); },
        barras:{vals:doce().map(function(i){ return v*(i+1)/100; }),letras:doce().map(function(i){ return i+1; }),sel:11,hasta:true,
          al:function(i){ m=i+1; return {cifra:v*m/100,sub:junta(v,m),bien:true}; }}};
      var r={yo:t("cm_meta"),estado:t("cm_tu"),frase:t("cm_idea"),tarjeta:ensena(tj),chips:chips("meta")};
      tj.botones=[{texto:t("cm_crear"),principal:true,fn:function(){
        if(hecha) return;
        if(!puede()) return noEs();
        hecha=true;
        var g=cmMeta(v,m);
        guarda(function(s){ return metaCrear(s,g); });
        hecho(tj,r,{titulo:t("cm_creada"),sub:tf("cb_mes",{x:eur(v/100)})+". "+junta(v,m),n:m,globo:tf("cm_globo",{x:eur(v/100)})},function(){
          if(!cmQuitaMeta(MC_CHAT.estado(),g)) return {corto:t("cm_cambio"),frase:t("cm_cambio")};
          guarda(function(s){ return cmQuitaMeta(s,g); });
          return {ok:true,corto:t("cm_fuera"),frase:t("cm_fuera_m")};
        });
      }}];
      return r;
    }
    /* La despensa es lo que queda del ingreso al pasar del límite y se calcula al pintar: no se le puede apuntar nada, ni se promete que
       crezca (con límite por gastar, no lo hace). Lo cierto es que deja de gastarse. */
    function aDespensa(){
      if(guardado) return;
      if(!puede()) return noEs();
      guardado=true; if(carta) carta.botones=[];
      var dice=tf("cm_menos",{x:eur(v/100)});
      final({titulo:dice,sub:t("cm_queda"),n:5});
      return {yo:t("cm_desp"),estado:t("cm_hecho"),frase:dice+" "+t("cm_queda")};
    }
    function aVivir(){ if(carta) carta.botones=[]; return {yo:t("cm_vivir"),estado:t("cm_hecho"),frase:negrita(tf("cm_vida",{x:eur(v/100)})),gesto:"contenta"}; }
    var hay=chips();
    // Con «Nada, para vivir» sola no hay nada que elegir.
    return hay.length>1?{luego:negrita(tf("cm_que",{x:eur(v/100)})),chips:hay}:{};
  };
})();
