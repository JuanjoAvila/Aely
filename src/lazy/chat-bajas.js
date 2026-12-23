/* «VER CUÁLES HAN SUBIDO», en el chat de la ardilla (24/12/2026): qué suscripciones han subido, marcar las que sobran,
   ir a su página de baja y avisar si vuelven a cobrar. Sale a public/chat-bajas.js, aparte del chat: el aviso tiene que
   llegar sin abrirlo, y la app solo pide este fichero si hay algo vigilado. */

/* ---- 1. Quién ha subido ----
   Los cobros son los del calendario (`csModelo`): ya sabe cuáles son de cada una y de qué cuenta. Una subida son DOS
   precios fijos, al céntimo, cada uno en dos periodos distintos y el nuevo mayor. Con un solo cobro no se sabe si es el
   precio nuevo, una prorrata o un cobro doble, y no se dice. Una pagada en otra moneda cambia de céntimos cada mes: no
   tiene precio fijo en euros, así que tampoco sale. La devolución es negativa y no llega al calendario. */
function cbNiveles(it){
  const medio=(it.per==="semana"?7:it.per==="anio"?365.25:30.44)*(it.cada||1)*CS_DIA/2, out=[];
  it.filas.filter(function(r){ return csFirme(r.e)&&r.amount>0; }).forEach(function(r){
    const u=out[out.length-1], c=csCent(r.amount);
    if(u&&u.c===c&&(u.e.origCur||"")===(r.e.origCur||"")){ if(r.ms-u.ms>medio){ u.n++; u.ms=r.ms; } }
    else out.push({c:c,n:1,ms:r.ms,ym:csYmDe(String(r.e.date)),e:r.e});
  });
  return out;
}
// Lo que pesa al mes, en céntimos: con ellos se suma, y así el botón dice justo la suma de lo marcado.
function cbMensual(it,c){ return Math.round(it.per==="semana"?c*52/12:it.per==="anio"?c/12:c/(it.cada||1)); }
/* De este último año: «desde marzo» no puede ser el marzo de hace dos. */
function cbSubidas(m, vigila){
  const corte=new Date(m.hoy.y,m.hoy.m-3,1).getTime();
  return m.items.filter(function(it){
    const u=it.filas[it.filas.length-1];
    return !it.dentro&&!it.baja&&u&&(it.serie?it.viva:u.ms>=corte)&&!cbVigilada(it,vigila);
  }).map(function(it){
    const l=cbNiveles(it), a=l[l.length-1], de=l[l.length-2];
    if(!a||!de||a.n<2||de.n<2||a.c<=de.c||a.ym<m.hoy.ym-11) return null;
    // Cobrada en otra moneda, o cambiada de moneda: los euros se mueven solos. Sube si sube en la suya.
    const x=de.e, y=a.e;
    if((x.origCur||"")!==(y.origCur||"")||y.origCur&&!(Math.abs(y.origAmount)>Math.abs(x.origAmount))) return null;
    const mes=cbMensual(it,a.c);
    return {key:it.key,nombre:it.nombre,cat:it.cat,per:it.per,cada:it.cada||1,de:de.c/100,a:a.c/100,desde:a.ym,mes:mes,mas:mes-cbMensual(it,de.c),item:it};
  }).filter(Boolean).sort(function(a,b){ return b.mas-a.mas||b.mes-a.mes||(a.nombre<b.nombre?-1:1); });
}
function cbSuma(l,campo){ return l.reduce(function(t,x){ return t+x[campo]; },0)/100; }

/* ---- 4 y 5. La vigilancia ----
   Va en el estado de la persona y en dos listas con `id`, que es lo que la sincronización une fila a fila:
   · `subsVigila`: qué se vigila y desde qué día;
   · `subsAvisado`: los cargos ya avisados. Aparte, porque quitar la vigilancia en un móvil mientras el otro avisa la
     resucitaba si las dos cosas iban en la misma fila (entre una baja y una edición se queda la edición). */
const CB_DIA=864e5;
function cbHoy(ms){ const p=madridYmdParts(ms); return p.ym+"-"+String(p.d).padStart(2,"0"); }
function cbDia(e){ return typeof e.date==="string"&&/^\d{4}-\d{2}-\d{2}/.test(e.date)?e.date.slice(0,10):cbHoy(dateMs(e.date)); }
function cbNombres(e){ return [e.merchant,e.obName].map(catKey).filter(Boolean); }
// Un cobro de verdad: ni ingreso, ni traspaso, ni el posible repetido, que es el mismo cargo leído dos veces.
function cbCargo(e){ return !!e&&e.amount>0&&!e.possibleDup&&!e.autoGemelo&&!CAT_NEUTRAS[e.category]&&e.category!=="ingreso"; }
function cbCerca(a,b){ return Math.abs(a-b)<=Math.max(0.5,Math.max(a,b)*0.1); }
function cbVigilada(it,vigila){
  return (vigila||[]).find(function(v){ return v&&v.per===it.per&&(v.tiendas||[]).some(function(k){ return it.mkeys.indexOf(k)>=0; })
    &&(!v.varias||cbCerca(v.imp,it.filas.length?it.filas[it.filas.length-1].amount:v.imp)); })||null;
}
/* Lo que se guarda al marcarla. `varias`: ese comercio cobra más cosas (una tienda de aplicaciones, dos suscripciones), y
   entonces solo avisa un cargo de su importe. `vistos`: los cobros retenidos que ya estaban; al confirmarse entran con
   fecha de después y no son un cobro nuevo. */
function cbVigilancia(it, state, ahora){
  const u=it.filas[it.filas.length-1], tiendas=Array.from(new Set(it.mkeys.concat.apply(it.mkeys,it.filas.slice(-3).map(function(r){ return cbNombres(r.e); }))));
  const suyas=new Set(it.filas.map(function(r){ return r.e; })), hoy=cbHoy(ahora), imp=u.amount;
  const del=(state.expenses||[]).filter(function(e){ return cbCargo(e)&&cbNombres(e).some(function(k){ return tiendas.indexOf(k)>=0; }); });
  return {id:"vg-"+uid(),nombre:it.nombre,cat:it.cat,per:it.per,tiendas:tiendas,imp:imp,desde:hoy,en:ahora,
    varias:del.some(function(e){ return !suyas.has(e)&&!cbCerca(e.amount,imp)&&ahora-dateMs(e.date)<400*CB_DIA; }),
    vistos:del.filter(function(e){ return !csFirme(e); }).map(cbHuella)};
}
function cbHuella(e){ return {e:String(e.id||""),x:e.extId||null,f:cbDia(e),c:Math.round(e.amount*100)}; }
/* ¿Es `e` el cargo de esta huella? Por su id o por la referencia del banco. Si aquella fila ya no está (el banco la cambió
   por la firme, o la del aviso del móvil por la suya), por importe y fecha cercana; si está, son dos cargos. */
function cbEs(h,e,hay){
  if(h.e&&h.e===String(e.id)||h.x&&(h.x===e.extId||h.x===e.obPendingRef)) return true;
  const c=Math.round(e.amount*100);
  return !(h.e&&hay.has(h.e))&&Math.abs(c-h.c)<=Math.max(50,h.c*0.02)&&Math.abs(Date.parse(cbDia(e))-Date.parse(h.f))<=7*CB_DIA;
}
/* Los cargos por los que hay que avisar AHORA, cada uno una vez. Solo los firmes y de un día posterior al de la marca: del
   mismo día no se sabe si fue antes o después. Una huella tapa un solo cargo. */
function cbNuevos(state){
  const vigila=(state.subsVigila||[]).filter(function(v){ return v&&v.id&&v.desde&&Array.isArray(v.tiendas); });
  if(!vigila.length) return [];
  const desde=vigila.reduce(function(a,v){ return v.desde<a?v.desde:a; },vigila[0].desde), del=expenseDeletedSet(state), hay=new Set(), van=[];
  (state.expenses||[]).forEach(function(e){
    if(!e) return; if(e.id) hay.add(String(e.id));
    if(cbCargo(e)&&!e.obPending&&cbDia(e)>desde&&!expenseIsTombstoned(e,del)) van.push(e);
  });
  const out=[], dichos=new Set();
  vigila.forEach(function(v){
    const huellas=(v.vistos||[]).concat((state.subsAvisado||[]).filter(function(a){ return a&&a.v===v.id; }));
    const suyos=van.filter(function(e){ return cbDia(e)>v.desde&&cbNombres(e).some(function(k){ return v.tiendas.indexOf(k)>=0; })&&(!v.varias||cbCerca(e.amount,v.imp)); })
      .sort(function(a,b){ return cbDia(a)<cbDia(b)?-1:1; });
    const usada=new Set(), tapa=function(e,vale){ const i=huellas.findIndex(function(h,n){ return !usada.has(n)&&vale(h,e); }); if(i>=0) usada.add(i); return i>=0; };
    // Primero las que se reconocen por su id: si no, un cargo parecido gastaba la huella de otro.
    const fijo=function(h,e){ return cbEs(Object.assign({},h,{f:""}),e,hay); };
    suyos.filter(function(e){ return !tapa(e,fijo); }).filter(function(e){ return !tapa(e,function(h,x){ return cbEs(h,x,hay); }); }).forEach(function(e){
      // Marcada en los dos móviles a la vez hay dos vigilancias de la misma: un aviso.
      if(dichos.has(e)) return; dichos.add(e);
      out.push({v:v,e:e,sello:Object.assign({id:v.id+"|"+e.id,v:v.id},cbHuella(e))});
    });
  });
  return out;
}

/* ---- 3. Dónde se dan de baja ----
   Solo direcciones oficiales comprobadas una a una el `f` de su fila: responden, son del dominio del servicio y, o su propia
   ayuda las da para cancelar, o son esa ayuda. HBO Max, DAZN, Movistar Plus+, Audible, Canva, Adobe y Crunchyroll se quedan
   fuera: contestan lo mismo a una dirección inventada o no se dejan leer, así que no se sabe si la página es esa. La
   primera que casa manda: lo cobrado por Google o Apple con su nombre se cancela en su servicio. */
const CB_BAJAS=[
  {re:/netflix/, url:"https://www.netflix.com/cancelplan", f:"2026-12-24"},
  {re:/spotify/, url:"https://www.spotify.com/account/subscription/manage/", f:"2026-12-24"},
  {re:/disney ?(\+|plus)/, url:"https://www.disneyplus.com/es-es/commerce/account", f:"2026-12-24"},
  {re:/prime ?video|(amazon|amzn).*prime/, url:"https://www.amazon.es/mm/pipeline/cancellation", f:"2026-12-24"},
  {re:/youtube/, url:"https://www.youtube.com/paid_memberships", f:"2026-12-24"},
  {re:/google one|google storage/, url:"https://support.google.com/googleone/answer/9056360?hl=es", f:"2026-12-24"},
  {re:/google play/, url:"https://play.google.com/store/account/subscriptions", f:"2026-12-24"},
  {re:/apple\.com\/bill|itunes|icloud|apple (music|tv|one|arcade)/, url:"https://account.apple.com/account/manage/section/subscriptions", f:"2026-12-24"},
  {re:/microsoft 365|office 365|microsoft\*365/, url:"https://account.microsoft.com/services/microsoft365", f:"2026-12-24"},
  {re:/playstation|ps plus/, url:"https://www.playstation.com/es-es/support/store/cancel-ps-store-subscription/", f:"2026-12-24"},
  {re:/chatgpt|openai/, url:"https://help.openai.com/es-es/articles/7232927-canceling-your-chatgpt-subscription", f:"2026-12-24"},
  {re:/claude\.ai|anthropic/, url:"https://claude.ai/settings/billing", f:"2026-12-24"},
  {re:/dropbox/, url:"https://www.dropbox.com/account/billing", f:"2026-12-24"},
  {re:/deezer/, url:"https://support.deezer.com/hc/es/articles/214349245", f:"2026-12-24"},
  {re:/filmin/, url:"https://ayuda.filmin.es/es/support/solutions/articles/47001259971", f:"2026-12-24"}
];
function cbPagina(nombres){ return CB_BAJAS.find(function(b){ return nombres.some(function(n){ return b.re.test(catKey(n)); }); })||null; }

/* ---- El aviso ----
   Lo llama App con algo vigilado y la nube ya leída. Uno por pasada: guardar su sello cambia el estado y trae la siguiente.
   Sale por las notificaciones y también en pantalla: en Android, sin el permiso, la notificación se da por enseñada. */
const _cbYa=new Set();
function cbAvisa(state,o){
  const x=cbNuevos(state).find(function(x){ return !_cbYa.has(x.sello.id); }); if(!x) return false;
  _cbYa.add(x.sello.id);
  const txt=function(){ return tf("cb_av_b",{n:x.v.nombre,x:eur(x.e.amount)}); };
  if(o.nat&&o.nat.showNotification){
    try{ Promise.resolve(o.nat.showNotification({title:t("cb_av_t"),body:txt(),gotoTarget:"exp|"+x.e.amount+"|"+(x.e.merchant||x.v.nombre),tag:"vuelve-"+x.sello.id})).catch(function(){}); }catch(e){}
  }
  o.toast(txt);
  o.set(function(s){ const l=s.subsAvisado||[]; return l.some(function(a){ return a&&a.id===x.sello.id; })?s:Object.assign({},s,{subsAvisado:l.concat([x.sello])}); });
  return true;
}
