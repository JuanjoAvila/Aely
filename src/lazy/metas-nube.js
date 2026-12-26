/* METAS CON LA NUBE: unir las de este móvil con las de los demás, y lo que viaja aparte para los que están sin actualizar.
   Fuera del index desde el 26/12/2026: no pinta nada, y solo hace falta al leer la nube. La pide `cloud.pullState` (00-core), que
   sin ella falla igual que sin red. Lo que usan las pantallas (escribir una meta, sus avisos y copias) sigue en 00-core. */
/* Sin los asientos de la despensa: se unen solos (`despensaJunta`) y no son de ninguna meta. Contándolos, usarla en un móvil
   mientras el otro aparta para una meta era un conflicto y se perdía una de las dos cosas. */
function goalSyncReserves(s){ return {rules:(s.settings||{}).reservaRules||[],log:(s.reservaLog||[]).filter(function(x){ return !esDespensa(x); })}; }
// Cada móvil asienta el mes a su hora: el mismo asiento con otra fecha, o en otro sitio de la lista, no es un cambio. Ni qué marca vio.
function goalSyncSinFecha(r){
  const pon=l=>l.slice().sort((a,b)=>String(a&&a.id)<String(b&&b.id)?-1:String(a&&a.id)>String(b&&b.id)?1:0);
  return {rules:pon(r.rules||[]),log:pon((r.log||[]).map(x=>{ if(!x||!x.id) return x; const y=Object.assign({},x); delete y.date; delete y.vio; return y; }))};
}
// Lo guardado y su marca no se comparan aquí. Que esté cumplida tampoco, porque sale de ello; menos en Libertad, donde no depende de lo apartado.
function goalSyncCampos(){
  const claves=new Set();
  Array.from(arguments).forEach(g=>Object.keys(g||{}).forEach(k=>{ if(k!=="saved"&&k!=="marca"&&(g.kind==="libertad"||k!=="done"&&k!=="doneAt")) claves.add(k); }));
  return [...claves];
}
function goalSyncMismo(a,b,k){
  // Aportar sin elegir banco deja `fromBank` sin valor, y el disco y la nube lo quitan: no es un cambio.
  const v=o=>Object.prototype.hasOwnProperty.call(o,k)?o[k]:undefined;
  return goalSyncEqual(v(a),v(b));
}
// Cambiar la marca ES escribir lo suyo, aunque la cifra quede igual.
function goalSyncTotal(x,b,a,ab){ return goalSyncMarcaId(x)!==goalSyncMarcaId(b)||goalSyncSuyo(x,a)!==goalSyncSuyo(b,ab); }
// ¿Ha escrito alguien en `x` desde `b`? Un asiento sube lo guardado, pero no es escribir. `a` y `ab`, lo asentado en cada una.
function goalSyncEscrita(x,b,a,ab){
  return goalSyncTotal(x,b,a,ab)||goalSyncCampos(x,b).some(k=>!goalSyncMismo(x,b,k));
}
// La meta `g` con `saved` guardado. Cumplida la dice quien ya enseñaba esa cifra; si no la enseñaba nadie, la regla de su tipo.
function goalSyncConGuardado(g,saved,lados){
  const de=lados.find(x=>goalSyncNum(x.saved)===saved), out=Object.assign({},g);
  if(!de) out.saved=saved; else if("saved" in de) out.saved=de.saved; else delete out.saved;
  if(g.kind==="libertad") return out;
  const igual=lados.find(x=>goalSyncNum(x.saved)===saved&&goalSyncEqual(x.target,g.target));
  if(igual){ ["done","doneAt"].forEach(k=>{ if(k in igual) out[k]=igual[k]; else delete out[k]; }); return out; }
  out.done=saved>=g.target&&(g.kind!=="emergencia"||g.target>0);
  const cuando=lados.find(x=>x.done&&x.doneAt);
  out.doneAt=out.done?(cuando?cuando.doneAt:new Date().toISOString()):null;
  return out;
}
/* `c` lleva lo que rodea a las metas: las apartadas (`apartadas`) y las reservas de cada lado (`b` lo confirmado, `l` este móvil, `r` la
   nube), si las reservas chocan y cuáles tienen un gasto aportado. */
function mergeGoalsThreeWay(base,local,remote,c){
  c=c||{}; local=Array.isArray(local)?local:[]; remote=Array.isArray(remote)?remote:[];
  const index=function(rows,apartadas){
    const m=new Map();
    for(const g of rows){ if(!g || typeof g.id!=="string" || !g.id || m.has(g.id)) return null; m.set(g.id,{g:g}); }
    // En las dos listas solo la deja un móvil sin actualizar: manda la de siempre, que es la que él ve.
    (apartadas||[]).forEach(g=>{ if(g && typeof g.id==="string" && g.id && !m.has(g.id)) m.set(g.id,{g:g,q:true}); });
    return m;
  };
  const de=k=>c[k]||{}, sin={rules:[],log:[]};
  const l=index(local,de("l").apartadas),r=index(remote,de("r").apartadas),b=Array.isArray(base)?index(base,de("b").apartadas):null;
  if(!l || !r || !b){
    return {goals:goalSyncCopy(remote),apartadas:goalSyncCopy(de("r").apartadas||[]),conflicts:goalSyncEqual(local,remote)?[]:[{code:"goals_base_missing",local:goalSyncCopy(local)}]};
  }
  const B=de("b").reservas||sin,L=de("l").reservas||sin,R=de("r").reservas||sin,log=c.choque||goalSyncEqual(L,B)?R.log:L.log;
  const aporte=c.aporte||(()=>false), goals=[],apartadas=[],conflicts=[];
  // Una regla o un asiento de esa meta que no estaban ni en lo confirmado ni en quien la quitó: la está usando.
  const nuevo=(X,Y,id)=>["rules","log"].some(k=>X[k].some(x=>x&&x.goalId===id&&(k==="rules"||x.amount>0&&!x.releaseOf)&&![B,Y].some(o=>o[k].some(y=>y&&y.id===x.id&&goalSyncEqual(x,y)))));
  new Set([...r.keys(),...l.keys(),...b.keys()]).forEach(function(id){
    const old=b.get(id); let left=l.get(id),right=r.get(id),g,q,suyo;
    if(old && !left) left={g:old.g,q:true,falta:true};
    // De las dos listas solo desaparece si la quitó un móvil sin actualizar: vale lo confirmado, apartado.
    if(old && !right) right={g:old.g,q:true,falta:true};
    const al=left?goalSyncAsentado(left.falta?B.log:L.log,id):0, ar=right?goalSyncAsentado(right.falta?B.log:R.log,id):0, af=goalSyncAsentado(log,id), lados=[right,left].filter(Boolean).map(x=>x.g);
    const enUno=(x,a)=>{ g=Object.assign({},x.g); q=!!x.q; suyo=goalSyncSuyo(x.g,a); }, idB=goalSyncMarcaId(old&&old.g), fields=[];
    let choca=null,distinto=false;
    if(!right) enUno(left,al);
    else if(!left || c.choque) enUno(right,ar);
    else if(!old){
      // Devuelta aquí tras quitarla un móvil sin actualizar, y quitada antes de saber si llegó: él la devolvería otra vez.
      if(!goalSyncEscrita(left.g,right.g,al,ar)){ enUno(right,ar); q=!!(left.q&&!(!c.alDia&&(c.devueltas||[]).includes(id))||right.q); }
      else if(right.q && !left.q) enUno(left,al);
      else{
        enUno(right,ar);
        // Con marca, si se pierde lo suyo lo dice ella (abajo); aquí solo los demás campos.
        distinto=!goalSyncMarcaId(left.g)||goalSyncCampos(left.g,right.g).some(k=>!goalSyncMismo(left.g,right.g,k));
      }
    } else {
      const ab=goalSyncAsentado(B.log,id); g={};
      goalSyncCampos(right.g,left.g,old.g).forEach(function(k){
        let source=right.g;
        if(goalSyncMismo(right.g,old.g,k)) source=left.g;
        else if(!goalSyncMismo(left.g,old.g,k) && !goalSyncMismo(left.g,right.g,k)) fields.push(k);
        if(Object.prototype.hasOwnProperty.call(source,k)) Object.defineProperty(g,k,{value:source[k],enumerable:true,writable:true,configurable:true});
      });
      // Lo suyo: quien lo escribió. Fijar un total vale sobre los asientos que se conocían; los de después suman siempre.
      const lw=goalSyncTotal(left.g,old.g,al,ab), a=(left.g.marca||{}).a||[], idR=goalSyncMarcaId(right.g);
      /* La nube trae una escritura de aquí que llegó sin respuesta: lo de después ya va encima, no choca. Entre dos al día tomarla por ajena
         dejaba una meta en 50.000,01 en vez de 50.000,21 (26/12/2026). Pero solo si nadie más ha podido ponerla ni cambiarla: tiene que ser
         posterior a lo confirmado (otro pudo volver a una de antes), no la automática del mes, que se llama igual en todos los móviles, ni
         la que lleva sumado algo que otro dejó aparte. */
      const eco=lw&&a.indexOf(idR)>a.indexOf(idB)&&right.g.marca.m!=="?"&&!right.g.marca.por&&!(c.crudas||{})[id];
      const mia=goalSyncVale(right.g,ar)&&(c.alDia?eco:a.includes(idR)), sl=goalSyncSuyo(left.g,al), sr=goalSyncSuyo(right.g,ar);
      /* Un móvil sin actualizar puede dejar en la nube un asiento que su meta no lleva sumado. La meta está como se confirmó: nadie la ha
         escrito, y contarlo como escritura tiraba los aportes de aquí (26/12/2026). */
      const suelto=!c.alDia&&lw&&!!left.g.marca&&ar!==ab&&goalMismosJuntos(right.g,old.g)&&!goalSyncVale(right.g,ar), rw=!mia&&!suelto&&goalSyncTotal(right.g,old.g,ar,ab), w=rw?right.g:left.g;
      suyo=rw?sr:sl; if(w.marca) g.marca=w.marca;
      /* El otro siguió escribiendo encima de lo que aquí ya estaba confirmado (va en su cadena), así que las dos escrituras salen de la misma
         cifra y se sabe cuánto puso cada uno: valen las dos. Mandando la nube se tiraba lo de aquí justo por no haber tirado lo suyo
         (26/12/2026). Si la suya ya lleva algo de aquí se contaría dos veces, y dos totales no se pueden sumar: ahí sigue mandando la nube,
         con su copia. La marca es la de aquí puesta sobre la suya, sin su cadena: lo de antes ya no es de lo que parte. */
      const lm=left.g.marca||{}, rm=right.g.marca||{}, aR=rm.a||[], suyas=a.slice(a.indexOf(idB)+1).concat(lm.id);
      const lleva=suyas.some(x=>x===idR||x===rm.de||aR.includes(x)||(rm.n||[]).some(y=>y[0]===x));
      const fija=m=>{ const l=m.a||[], i=m.f?l.indexOf(m.f[0]):0; return m.m==="="||!!m.f&&(i<0||i>l.indexOf(idB)); };
      if(c.alDia&&lw&&rw&&idB&&aR.includes(idB)&&(lm.de===idB||a.includes(idB))&&!lleva&&!(c.crudas||{})[id]&&[lm,rm].every(m=>m.m!=="?"&&!m.por)&&!(fija(lm)&&fija(rm))&&goalSyncVale(left.g,al)&&goalSyncVale(right.g,ar)){
        suyo=goalSyncNum(sl+sr-goalSyncSuyo(old.g,ab)); g.marca=Object.assign({},lm,{s:suyo,de:idR}); delete g.marca.a;
        // Siempre se dice: puede ser el mismo ingreso apuntado en los dos. Sin copia: lo de aquí ya está dentro, y «Sumar» lo contaría otra vez.
        conflicts.push({code:"goals_junta",goalId:id,local:goalSyncCopy(left.g),notified:true});
      }
      if(lw && rw && sl!==sr && !goalSyncMarcaId(left.g)) fields.push("saved");
      /* Lo escribió un móvil sin marca y los dos enseñan el mismo total con asientos distintos: no se sabe si ya los contaba. Sumarlos
         otra vez sería inventar dinero: se queda ese total, se avisa y la copia lleva los dos: ese y el que sería sumándolos. */
      if(lw!==rw && al!==ar && sl!==sr && goalSyncNum(left.g.saved)===goalSyncNum(right.g.saved) && !goalSyncVale(w,rw?ar:al)){
        const x=goalSyncNum(left.g.saved),y=goalSyncNum(sl+af); choca={total:y===x?goalSyncNum(sr+af):y,queda:x,dos:true};
        suyo=goalSyncNum((left.g.saved||0)-af); g.marca={m:"?",s:suyo,id:"?"+idB}; if(idB) g.marca.de=idB;
      }
      // Tampoco se sabe si ese asiento ya se contaba: se queda lo que se ve aquí y la copia lleva lo que sería con él.
      if(suelto&&af!==al){
        const x=goalSyncNum(left.g.saved); choca={total:goalSyncNum(sl+af),queda:x,dos:true};
        suyo=goalSyncNum(x-af); g.marca=Object.assign({},left.g.marca,{s:suyo});
      }
      // Apartada en lo confirmado y de vuelta con otra cifra que no firma nadie: también es de un móvil sin actualizar. Aquí y no solo en «en
      // las dos listas»: si otro móvil lee antes, la nube ya llega con una sola y este se quedaba sin su copia (fila 65).
      if(old.q && !right.q && rw && !goalSyncVale(right.g,ar)) choca={total:goalSyncNum(left.g.saved),queda:goalSyncNum(right.g.saved)};
      // Lo que llegó de aquí sin respuesta no es que el otro la esté usando: quitada en los dos, volvía sola (26/12/2026).
      const lu=goalSyncEscrita(left.g,old.g,al,ab)||nuevo(L,R,id), ru=(eco?goalSyncCampos(right.g,old.g,left.g).some(k=>!goalSyncMismo(right.g,old.g,k)&&!goalSyncMismo(right.g,left.g,k)):goalSyncEscrita(right.g,old.g,ar,ab))||nuevo(R,L,id);
      /* Si la quitó un móvil sin actualizar (no está en ninguna lista), se devuelve cuando la devolvería otro como él: en cuanto aquí difiera
         en algo de lo confirmado, claves sin valor incluidas. Si no, se iba con un aporte que entre dos de los viejos se quedaba (26/12/2026). */
      const viejo=!c.alDia&&!!right.falta&&!goalSyncEqual(left.g,old.g), delMes=goalSyncAsentado(R.log.filter(x=>x&&String(x.id).indexOf("mensual|")===0&&!B.log.some(y=>y&&y.id===x.id)),id);
      // Subió por una reserva de aquí cuya respuesta no llegó: igual. La del mes no cuenta, la ponen todos los móviles solos (fila 13).
      const sube=goalSyncNum((right.g.saved||0)-delMes)!==goalSyncNum(old.g.saved);
      // Si el otro móvil ya ha firmado algo es que está al día y entiende las quitadas: se respeta la de aquí (`goalSyncOtroNuevo`).
      q=old.q?!!(left.q&&right.q):left.q&&right.q?true:left.q?!(ru||(sube||c.tira)&&!c.otroNuevo&&!c.alDia):right.q?!(lu||viejo):false;
    }
    /* Lo escrito a mano aquí y sin confirmar que no queda. Con quien lo cambió después de leerlo no se ha perdido nada; si no lo leyó, copia
       de lo que se puso y de sus aportes (los que sí llegaron no se ofrecen); y si no se puede saber, se dice que ha cambiado y la copia
       lleva los aportes solo para consultarlos (`duda`): el envío pudo llegar sin respuesta y sumarlos los contaría dos veces. */
    const lm=left&&!left.falta&&left.g.marca, vino=lm&&lm.id&&lm.id!==idB&&(!lm.por||lm.mano)&&goalSyncMarcaId(g)!==lm.id?goalSyncVino(lm,g.marca,idB):"si";
    // Lo mismo puesto en los dos no ha perdido nada; el mismo total con un aporte de menos, sí.
    const n=vino!=="si"?(lm.n||[]).filter(x=>x[0]!==goalSyncMarcaId(g)&&x[0]!==(g.marca||{}).de&&!((g.marca||{}).n||[]).some(y=>y[0]===x[0])):[], queda=goalSyncNum(Math.max(0,suyo+af));
    if(vino!=="si"&&(n.length||goalSyncNum(left.g.saved)!==queda)){
      if(old) fields.push("saved");
      choca={id:lm.id,total:goalSyncNum(left.g.saved),queda:queda};
      if(n.length) choca.n=n;
      if(vino==="?") choca.duda=true;
    }
    if((fields.length||choca||distinto) && !(left.q&&q)){
      const c1={code:"goals_field_conflict",goalId:id,local:goalSyncCopy(left.g)};
      if(old) c1.fields=fields;
      if(choca) c1.copia=goalSyncCopy(choca);
      if(vino==="?"&&fields.length<2&&!distinto) c1.duda=true; else c1.mano=true;
      conflicts.push(c1);
      /* Debajo de esos aportes iba un total puesto a mano: copia aparte, porque la de los aportes se va al pulsar «Sumar» y con ella se iba la
         única señal del total. Si llegó a la nube (`tras`: él o lo que se escribió aquí encima), quien vino después ya lo había leído. */
      const f=n.length&&lm.f, tras=f?(lm.a||[]).slice(Math.max(0,(lm.a||[]).indexOf(f[0]))):[];
      if(f&&f[1]!==queda&&![goalSyncMarcaId(g),(g.marca||{}).de,idB].some(x=>tras.includes(x))){
        const c2={id:f[0],total:f[1],queda:queda}; if(vino==="?") c2.duda=true;
        // El choque ya se avisa con la de arriba.
        conflicts.push({code:c1.code,goalId:id,local:goalSyncCopy(left.g),copia:c2,notified:true});
      }
    }
    // En las dos listas y con otra cifra (solo la deja un móvil sin actualizar): manda la de siempre y de la otra queda copia, si no la hay ya.
    const doble=(de("r").apartadas||[]).find(x=>x&&x.id===id);
    if(right&&!right.q&&doble&&goalSyncNum(doble.saved)!==goalSyncNum(right.g.saved)&&!conflicts.some(k=>k.goalId===id&&k.copia&&k.copia.total===goalSyncNum(doble.saved))) conflicts.push({code:"goals_dos_listas",goalId:id,local:goalSyncCopy(doble),mano:true,copia:{total:goalSyncNum(doble.saved),queda:goalSyncNum(right.g.saved)}});
    if(q && aporte(id)) q=false;
    const queda1=goalSyncCopy(goalSyncConGuardado(g,Math.max(0,goalSyncNum(suyo+af)),lados));
    // Aportar sin banco deja aquí la clave sin valor. Se conserva hasta cerrar la app: dice que en este móvil se ha usado la meta (`viejo`).
    if(left&&!left.q&&!c.choque&&!c.alDia) Object.keys(left.g).forEach(k=>{ if(left.g[k]===undefined&&!(k in queda1)) queda1[k]=undefined; });
    (q?apartadas:goals).push(queda1);
  });
  return {goals:goals,apartadas:apartadas,conflicts:conflicts,devueltas:goals.map(g=>g.id).filter(id=>b.has(id)&&!r.has(id))};
}
/* ¿El otro móvil está al día? Solo lo prueba una marca de la nube que no se puso aquí; si lo último que llega es una cifra que no firma
   nadie, es de uno sin actualizar. Sin pruebas vale lo de antes (de entrada, no): callado, uno viejo y uno nuevo dejan la misma nube, y con
   el viejo quitar la meta se llevaba dinero que entre dos como él se quedaba (26/12/2026). */
function goalSyncOtroNuevo(kept,prev,remote){
  let hay=!!kept.otroNuevo; const junta=(a,b)=>(a||[]).concat(b||[]), log=(remote.reservaLog||[]), b=junta(kept.base,kept.apartadas), l=junta(prev.goals,prev.metasQuitadas);
  junta(remote.goals,remote.metasQuitadas).forEach(g=>{
    const o=b.find(x=>x&&g&&x.id===g.id), id=goalSyncMarcaId(g); if(!o) return;
    const a=goalSyncAsentado(log,g.id);
    if(!goalSyncVale(g,a)){ if(goalSyncSuyo(g,a)!==goalSyncSuyo(o,goalSyncAsentado((kept.reserves||{}).log,g.id))) hay=false; return; }
    const m=(l.find(x=>x&&x.id===g.id)||{}).marca||{};
    if(g.marca.m!=="?"&&id!==goalSyncMarcaId(o)&&id!==m.id&&!(m.a||[]).includes(id)&&!(m.n||[]).some(x=>x[0]===id)) hay=true;
  });
  return hay;
}
// Tras una lectura BUENA de la tabla de gastos: vuelve lo apartado que tiene un aporte vivo. Sin nada que devolver, el mismo estado.
function goalSyncDevuelve(s){
  const l=s.metasQuitadas||[], vuelven=l.length?l.filter(g=>metaTieneAportes(s,g.id)):l;
  if(!vuelven.length) return s;
  const hay=id=>(s.goals||[]).some(x=>x.id===id), out=Object.assign({},s,{goals:(s.goals||[]).concat(vuelven.filter(g=>!hay(g.id))),metasQuitadas:l.filter(g=>vuelven.indexOf(g)<0)});
  const meta=s._goalSync; if(!meta) return out;
  const prestadas=goalFirmaAlDia(meta.firma)?null:goalSyncPrestadas(meta,vuelven), unaVez=vuelven.filter(g=>{ const b=(meta.base||[]).find(x=>x&&x.id===g.id); return b&&!goalMismosJuntos(g,b); }).map(g=>g.id);
  if(meta.mias||prestadas) out._goalSync=goalSyncConMias(prestadas?Object.assign({},meta,{prestadas:Object.assign({},meta.prestadas,prestadas)},unaVez.length?{unaVez:(meta.unaVez||[]).concat(unaVez)}:null):meta,meta.mias,out.goals);
  return out;
}
/* Quitadas aquí y de vuelta porque se estaban usando, con la nube sin enterarse todavía: un móvil sin actualizar no las tendría y no
   escribiría en ellas. Mientras el otro no las mueva, lo que se escriba aquí va aparte (`goalNubeEscribe`). Guarda cómo está cada una.
   Si vuelve por un gasto y aquí se había apuntado algo ANTES de quitarla, no se sabe cuál de dos cosas habría hecho un viejo: con el gasto ya
   leído no la habría quitado y lo habría subido; sin él, no. Va aparte solo hasta la lectura siguiente (`unaVez`): da tiempo a que el otro
   suba lo suyo, y si no ha escrito nada pasa a los campos de siempre para que él también lo vea (26/12/2026). */
function goalSyncPrestadas(meta,goals){
  const out={}; goals.forEach(g=>{ const b=(meta.base||[]).find(x=>x&&x.id===g.id); if(b) out[g.id]=goalSyncCopy(((meta.crudas||{})[g.id]||{j:goalJuntos(b)}).j); });
  return Object.keys(out).length?out:null;
}
function goalSyncConMias(meta,mias,goals){
  const out=Object.assign({},meta), l=(mias||[]).filter(id=>!goals.some(g=>g&&g.id===id));
  if(l.length) out.mias=l; else delete out.mias;
  return out;
}
/* ¿Pierde este móvil algo hecho A MANO en un choque de reservas? Una regla, un asiento que no sea el automático del mes, algo escrito
   en una meta o haberla quitado. Lo automático se vuelve a asentar solo: avisar de eso sería alarmar por nada. */
function goalSyncPierde(l,b,r,quedan){
  const tiene=(o,k,x)=>o.reservas[k].some(y=>y&&y.id===x.id&&goalSyncEqual(x,y));
  if(["rules","log"].some(k=>{
    const cuenta=x=>x&&(k==="rules"||x.amount>0&&!x.releaseOf&&String(x.id).indexOf("mensual|")!==0);
    return l.reservas[k].some(x=>cuenta(x)&&!tiene(b,k,x)&&!tiene(r,k,x))||b.reservas[k].some(x=>cuenta(x)&&!l.reservas[k].some(y=>y&&y.id===x.id)&&r.reservas[k].some(y=>y&&y.id===x.id));
  })) return true;
  return l.goals.concat(l.apartadas).some(g=>{
    const q=l.goals.indexOf(g)<0, enB=b.goals.concat(b.apartadas).find(x=>x.id===g.id), queda=quedan.goals.find(x=>x.id===g.id), final=queda||quedan.apartadas.find(x=>x.id===g.id);
    if(q) return !!queda&&b.apartadas.indexOf(enB)<0;
    if(!enB) return !!final&&goalSyncEscrita(g,final,goalSyncAsentado(l.reservas.log,g.id),goalSyncAsentado(r.reservas.log,g.id));
    const suyo=(x,o)=>goalSyncSuyo(x,goalSyncAsentado(o.reservas.log,g.id)), m=g.marca, auto=m&&(m.por&&!m.mano||final&&goalSyncVino(m,final.marca,"")==="si");
    return !final||!auto&&suyo(g,l)!==suyo(enB,b)&&suyo(g,l)!==suyo(final,r)&&goalSyncNum(g.saved)!==goalSyncNum(final.saved)||goalSyncCampos(g,enB).some(k=>!goalSyncMismo(g,enB,k)&&!goalSyncMismo(g,final,k));
  });
}
/* LO QUE UN MÓVIL SIN ACTUALIZAR NO PUEDE UNIR VIAJA APARTE (26/12/2026). La 330 y la 14 tratan lo guardado, el objetivo y si está
   cumplida como UNA cosa: si cambia en la nube mientras tienen un aporte sin subir, se quedan con lo de la nube y tiran el aporte sin
   decirlo ni dejar rastro. Al chocar, esta versión une y subía el resultado, y con ese movimiento, que entre dos de los viejos no
   existía, le costaba 20 € al otro. Ahora lo unido va en `apartado` ({saved, target, done, doneAt, de: lo que se dejó como estaba}) y los
   cuatro campos quedan en la nube como los puso el otro. Los viejos conservan la clave sin entenderla, y los nuevos leen las dos cosas
   juntas (`goalNubeMeta`). Solo se mueven los cuatro cuando también los habría movido un viejo: al escribir aquí habiendo leído lo último.
   En el móvil las metas están siempre enteras: esto solo existe al leer (`goalNubeLee`) y al subir (`goalNubeEscribe`). */
function goalJuntosClaves(){ return ["saved","target","done","doneAt"]; }
function goalJuntos(g){ const out={}; goalJuntosClaves().forEach(k=>{ if(g&&g[k]!==undefined) out[k]=g[k]; }); return out; }
function goalMismosJuntos(a,b){ return goalSyncEqual(goalJuntos(a),goalJuntos(b)); }
function goalConJuntos(g,juntos,apartado){
  const out=Object.assign({},g); goalJuntosClaves().forEach(k=>{ delete out[k]; }); delete out.apartado;
  Object.assign(out,juntos); if(apartado) out.apartado=apartado; return out;
}
/* Una meta de la nube, entera. El objetivo que cambie después un móvil viejo manda, y un asiento suyo se suma con lo apartado. Pero si movió la
   cifra a mano no se sabe si sumó o fijó, y él no veía lo apartado: sumárselo inventaba 50 € sobre un total puesto a 200. Manda la nube, y lo
   apartado queda en `pierde`, para el aviso y la copia (26/12/2026). `log`, el registro tal cual está en la nube. */
function goalNubeMeta(g,log,pierde){
  const a=g&&g.apartado; if(!a||!a.de) return g;
  if(goalMismosJuntos(g,a.de)) return goalConJuntos(g,goalJuntos(a));
  const j=goalJuntos(g), n=v=>Number(v)||0, asentado=goalSyncAsentado(log,g.id), asientos=(a.res||[]).filter(c=>c.k==="log"&&c.v&&!c.de), suyo=goalSyncNum(n(a.saved)-n(a.de.saved)-goalSyncAsentado(asientos.map(c=>c.v),g.id));
  // Una 377 que aún no constaba sí firma: lo que suma, suma.
  const firmada=goalSyncVale(g,asentado)&&goalSyncMarcaId(g)!==(a.id||"");
  let marca=g.marca;
  // Si lo apartado era solo el objetivo no hay dinero que perder ni nada que avisar.
  if((suyo||asientos.length)&&(firmada?g.marca.m==="=":goalSyncNum(n(g.saved)-asentado)!==goalSyncNum(n(a.de.saved)-n(a.de.a)))){
    const de=(suyo>0?[[a.id||"a",suyo]]:[]).concat(asientos.filter(c=>c.v.amount>0&&!c.v.releaseOf&&String(c.id).indexOf("mensual|")!==0).map(c=>[c.id,goalSyncAsentado([c.v],g.id)]));
    if(pierde) pierde[g.id]={id:a.id||"a",total:goalSyncNum(a.saved),queda:goalSyncNum(g.saved),n:de};
    if(!firmada&&a.id) marca={m:"?",s:goalSyncNum(n(g.saved)-asentado),id:"?"+a.id,de:a.id};
  } else {
    j.saved=goalSyncNum(Math.max(0,n(g.saved)+n(a.saved)-n(a.de.saved)));
    if(firmada) marca=Object.assign({},marca,{s:goalSyncNum(marca.s+suyo)});
  }
  if(marca!==g.marca) g=Object.assign({},g,{marca:marca});
  if(goalSyncEqual(g.target,a.de.target)) j.target=a.target;
  if(g.kind!=="libertad"){
    j.done=j.saved>=j.target&&(g.kind!=="emergencia"||j.target>0);
    // Sin reloj: se rehace en cada lectura, y con la hora de ahora cada una sería un cambio.
    j.doneAt=j.done?(g.doneAt||a.doneAt||g.createdAt||null):null;
  }
  return goalConJuntos(g,j);
}
/* Lo mismo con el registro de reservas, que ellos comparan entero: un asiento de aquí que uno de ellos habría tirado le costaría todo lo
   pendiente al otro. Va en `apartado.res`, en la meta de ese asiento o regla: {k: "log" o "rules", id, v: cómo queda, de: cómo estaba}. */
function goalResSinFecha(k,x){ return x?goalSyncSinFecha({[k]:[x]})[k][0]:x; }
function goalResCambios(de,a){
  const out=[]; let vale=true;
  ["rules","log"].forEach(k=>{
    const mapa=l=>{ const m=new Map(); (l||[]).forEach(x=>{ if(!x||!x.id||m.has(x.id)) vale=false; else m.set(x.id,x); }); return m; }, m=mapa(de[k]), n=mapa(a[k]);
    n.forEach((x,id)=>{ const y=m.get(id); if(!y) out.push({k:k,id:id,v:x}); else if(!goalSyncEqual(goalResSinFecha(k,x),goalResSinFecha(k,y))) out.push({k:k,id:id,v:x,de:y}); });
    m.forEach((y,id)=>{ if(!n.has(id)) out.push({k:k,id:id,de:y}); });
  });
  return vale?out:null;
}
// ¿Todo lo que cambió la nube está ya aquí? Es una subida de este móvil que llegó sin respuesta: no choca con lo que se apuntó después.
function goalResLlevo(base,local,nube){
  const c=goalResCambios(base,nube); if(!c) return false;
  return c.every(x=>{ const y=local[x.k].find(z=>z&&z.id===x.id); return x.v?!!y&&goalSyncEqual(y,x.v):!y; });
}
function goalNubeReservas(data,res){
  const pon=(k,l)=>res.filter(c=>c.k===k).reduce((l,c)=>{
    const i=l.findIndex(x=>x&&x.id===c.id);
    if(!c.de) return i<0?l.concat(c.v):l;
    // Si un móvil viejo lo cambió después, manda lo suyo.
    return i<0||!goalSyncEqual(goalResSinFecha(k,l[i]),goalResSinFecha(k,c.de))?l:c.v?l.map((x,j)=>j===i?c.v:x):l.filter((x,j)=>j!==i);
  },l||[]);
  return Object.assign({},data,{reservaLog:pon("log",data.reservaLog),settings:Object.assign({},data.settings,{reservaRules:pon("rules",(data.settings||{}).reservaRules)})});
}
/* Lo leído, con las metas y las reservas enteras. En `crudas`, cómo están de verdad en la nube las que llevan algo aparte, y en `reservas`
   su registro tal cual si no es el que se lee. */
function goalNubeLee(data){
  // Un móvil viejo puede dejarla en las dos listas: manda la de siempre, y el dinero aparte de la otra ya no habla de ella.
  const crudas={}, res=[], pierde={}, enLista=new Set((data&&data.goals||[]).map(g=>g&&g.id)), lista=(l,q)=>Array.isArray(l)&&l.some(g=>g&&g.apartado)?l.map(g=>{
    if(!g||!g.apartado) return g;
    if(g.id&&!crudas[g.id]){
      if(!(q&&enLista.has(g.id))) crudas[g.id]={j:goalJuntos(g),a:g.apartado};
    }
    const x=goalNubeMeta(g,data.reservaLog,pierde), t=pierde[g.id];
    if(t&&crudas[g.id]) crudas[g.id].t=t;
    if(Array.isArray(g.apartado.res)) res.push(...g.apartado.res.filter(c=>c&&c.id&&(c.v||c.de)&&!(t&&c.k==="log")&&!res.some(o=>o.k===c.k&&o.id===c.id)));
    return x===g?goalConJuntos(g,goalJuntos(g)):x;
  }):l;
  const sonda=data&&Array.isArray(data.metasQuitadas)&&data.metasQuitadas.some(goalEsSonda);
  const goals=lista(data&&data.goals), quitadas=lista(sonda?data.metasQuitadas.filter(g=>!goalEsSonda(g)):data&&data.metasQuitadas,true);
  if(!data||goals===data.goals&&quitadas===data.metasQuitadas) return {data:data,crudas:crudas};
  const entera=Object.assign({},data,{goals:goals},data.metasQuitadas?{metasQuitadas:quitadas}:null);
  // La lista que nació con la sonda no existía: dejarla vacía pondría la clave en la cartera de otro titular (fila 61). La usada se queda (65).
  if(sonda&&!quitadas.length&&!data.metasQuitadas.some(g=>goalEsSonda(g)&&g.usada)) delete entera.metasQuitadas;
  return res.length?{data:goalNubeReservas(entera,res),crudas:crudas,reservas:goalSyncReserves(data)}:{data:entera,crudas:crudas};
}
/* Un móvil viejo que quita una meta se lleva con ella los asientos que iban aparte, y no ha tocado el registro. Sin reponerlos parecía un
   choque de reservas, y por él se tiraba todo lo que hubiera aquí sin subir (26/12/2026). */
function goalNubeSinMeta(leida,kept){
  const data=leida.data; if(!data||!kept||!kept.reservasCrudas||!kept.reserves) return leida;
  const hay=new Set((data.goals||[]).concat(data.metasQuitadas||[]).map(g=>g&&g.id));
  const faltan=(goalResCambios(kept.reservasCrudas,kept.reserves)||[]).filter(c=>!hay.has((c.v||c.de).goalId));
  return faltan.length?Object.assign({},leida,{data:goalNubeReservas(data,faltan),reservas:leida.reservas||goalSyncReserves(data)}):leida;
}
/* QUIÉN ESCRIBE EN LAS METAS (26/12/2026). Entre dos móviles al día no hay nada que apartar: la fusión de siempre ya une lo de los dos, y
   mezclarla con lo de arriba hacía volver metas quitadas y perder aportes que antes se quedaban. Pero callado, uno viejo y uno nuevo dejan
   la misma nube. Por eso cada móvil al día firma lo que sube en `metasFirma`: {ids: los móviles al día que se conocen, h: la huella de las
   metas y reservas tal como quedaron, v: el día en que se vio escribir a uno sin actualizar}. Si la huella no cuadra, lo último lo escribió
   uno que la conserva sin entenderla. Puede ser la 377, que tampoco sabe leer lo apartado y a la que hay que hablarle como siempre: se la
   conoce por su marca, y consta como "377". O uno de antes: con él en casa, treinta días se aparta todo aunque haya más de uno al día. */
const GOAL_VIEJO_MS=30*864e5;
/* LA SONDA. Mientras no consta con quién se habla, lo que se sube lleva en `metasQuitadas` una entrada sin id. La 377 se queda solo con las
   que tienen id, así que la quita en cuanto abre, aunque no toque nada; uno de antes no conoce la lista y la deja. Sin ella, una 377
   callada pasaba por un móvil viejo hasta su primera escritura, y lo que se hacía mientras se perdía o volvía (26/12/2026). */
function goalEsSonda(g){ return !!g&&!g.id&&g.sonda===1; }
function goalMovilId(){
  let id=store.get("micartera_v3_movil"); if(!id){ id=goalMovilId.id||(goalMovilId.id=uid()); store.set("micartera_v3_movil",id); }
  return id;
}
function goalFirmaHuella(data){ return obConfirmedHash(obStateCanonical([data.goals||[],data.metasQuitadas||[],goalSyncReserves(data)])); }
function goalFirmaLee(cruda,quien,sabida){
  const f=cruda&&cruda.metasFirma; if(!f||!Array.isArray(f.ids)) return {ids:[]};
  const ids=f.ids.slice(), es377=ids.indexOf("377")>=0, escribio=f.h===goalFirmaHuella(cruda)?"":quien?quien():"?";
  const cazada=!!escribio&&f.s===1&&!(cruda.metasQuitadas||[]).some(goalEsSonda);
  if((escribio==="377"||cazada)&&!es377) ids.push("377");
  // Sin saberse quién fue, el único que consta es el sospechoso; si ninguno de los que constan escribe sin firmar, es uno de antes.
  // Lo que ya se dedujo de esta misma fila no se olvida al releerla: hasta que alguien al día la firme no lo dice ella.
  if(sabida&&sabida.ids.indexOf("377")>=0&&ids.indexOf("377")<0) ids.push("377");
  const visto=[f.v,sabida&&sabida.v].filter(Boolean).sort().pop();
  const v=escribio==="viejo"||escribio==="?"&&!es377&&!cazada&&ids.some(id=>id!==goalMovilId())?new Date().toISOString().slice(0,10):visto;
  return Object.assign({ids:ids},v?{v:v}:null);
}
/* Quién ha escrito sin firmar desde lo último confirmado: "377" si dejó una marca suya que cuadra o apartó una meta, "viejo" si movió una cifra
   sin marca o quitó la meta del todo, y "?" si solo tocó lo que los dos escriben igual (el nombre, el objetivo). */
function goalFirmaQuien(kept,prev,remote,cruda){
  if(!kept) return "?";
  const junta=(a,b)=>(a||[]).concat(b||[]), de=(l,id)=>l.find(x=>x&&x.id===id), l=junta(prev.goals,prev.metasQuitadas), r=junta(remote.goals,remote.metasQuitadas), c=junta(cruda.goals,cruda.metasQuitadas);
  const quitada=(s,id)=>!!de(s.metasQuitadas||[],id)&&!de(s.goals||[],id), log=(kept.reserves||{}).log; let al377=false, viejo=false;
  junta(kept.base,kept.apartadas).forEach(o=>{
    const g=o&&de(r,o.id), x=o&&de(c,o.id); if(!o) return; if(!g||!x||g.marca&&g.marca.m==="?"&&g.marca.id==="?"+(x.apartado||{}).id){ viejo=true; return; }
    const m=(de(l,o.id)||{}).marca||{}, id=goalSyncMarcaId(g), a=goalSyncAsentado(remote.reservaLog,o.id), vale=goalSyncVale(g,a)||goalSyncVale(x,goalSyncAsentado(cruda.reservaLog,o.id));
    if(!vale){ if(goalSyncSuyo(g,a)!==goalSyncSuyo(o,goalSyncAsentado(log,o.id))) viejo=true; }
    else if(g.marca.m!=="?"&&id!==goalSyncMarcaId(o)&&id!==m.id&&!(m.a||[]).includes(id)&&!(m.n||[]).some(y=>y[0]===id)) al377=true;
    if(quitada(remote,o.id)&&!de(kept.apartadas||[],o.id)&&!quitada(prev,o.id)) al377=true;
  });
  return viejo?"viejo":al377?"377":"?";
}
function goalFirmaPon(data,firma){
  const yo=goalMovilId(), f=firma||{ids:[]}, sonda=!goalFirmaAlDia(f)&&f.ids.indexOf("377")<0;
  if(sonda) data=Object.assign({},data,{metasQuitadas:(data.metasQuitadas||[]).concat(Object.assign({sonda:1},data.metasQuitadas?{usada:1}:null))});
  return Object.assign({},data,{metasFirma:Object.assign({ids:f.ids.filter(id=>id!==yo).slice(-19).concat(yo),h:goalFirmaHuella(data)},f.v?{v:f.v}:null,sonda?{s:1}:null)});
}
// ¿Consta que el otro está al día y que nadie sin actualizar ha escrito hace poco?
// La fecha no se borra de la nube al caducar: un reloj adelantado se la quitaría a los demás.
function goalFirmaAlDia(f){ return !!f&&!(f.v&&Date.now()-Date.parse(f.v)<GOAL_VIEJO_MS)&&f.ids.some(id=>id!==goalMovilId()); }
// Quien aún no consta se presenta una vez: hasta que escribiera algo, el otro no sabría que está al día. Lo que se sabe de los demás también sube.
function goalFirmaClave(data){ const f=data.metasFirma, hay=id=>!!f&&Array.isArray(f.ids)&&f.ids.indexOf(id)>=0; return Object.assign({},data,{metasFirma:[hay(goalMovilId()),hay("377"),f&&f.v||""]}); }
/* Lo que se sube: los cuatro campos de cada meta y el registro, como están en la nube si aquí no se ha escrito nada nuevo en ellos, y lo
   demás en `apartado`. */
function goalNubeEscribe(data,meta){
  if(!meta||!meta.base) return data;
  return goalFirmaPon(goalFirmaAlDia(meta.firma)?data:goalNubeAparta(data,meta),meta.firma);
}
function goalNubeAparta(data,meta){
  const enBase=new Map(); meta.base.concat(meta.apartadas||[]).forEach(g=>{ if(g&&g.id&&!enBase.has(g.id)) enBase.set(g.id,g); });
  const crudas=meta.crudas||{}, unidas=meta.unidas||{}, todas=(data.goals||[]).concat(data.metasQuitadas||[]);
  const mias=goalSyncReserves(data), sin=goalSyncSinFecha(mias), cruda=meta.reservasCrudas||meta.reserves, igual=!!meta.reserves&&goalSyncEqual(sin,goalSyncSinFecha(meta.reserves));
  let res=null, entero=true;
  const prestada=id=>!!(meta.prestadas||{})[id], suelta=id=>(meta.sueltas||[]).indexOf(id)>=0;
  if(cruda){
    entero=!!(meta.reservasCrudas&&igual||meta.unidasRes&&goalSyncEqual(sin,meta.unidasRes));
    if(entero||meta.prestadas) res=goalResCambios(cruda,mias);
    if(res&&!entero){ res=res.filter(c=>prestada((c.v||c.de).goalId)); if(!res.length) res=null; }
    if(res&&meta.sueltas){ const n=res.length; res=res.filter(c=>!suelta((c.v||c.de).goalId)); if(res.length!==n) entero=false; if(!res.length) res=null; }
    if(res&&res.some(c=>!todas.some(g=>g&&g.id===(c.v||c.de).goalId))) res=null;
  }
  // El registro que se sube: el de la nube, o el de aquí sin lo que va aparte.
  const sinRes=(k,l)=>{ const m=new Map(res.filter(c=>c.k===k).map(c=>[c.id,c.de])), hay=new Set((l||[]).map(x=>x&&x.id));
    return (l||[]).map(x=>x&&m.has(x.id)?m.get(x.id):x).filter(Boolean).concat([...m].filter(([id,de])=>de&&!hay.has(id)).map(x=>x[1])); };
  const log=!res?data.reservaLog:entero?cruda.log:sinRes("log",data.reservaLog);
  const lista=l=>{
    if(!Array.isArray(l)) return l;
    const out=l.map(g=>{
      const b=g&&enBase.get(g.id), suyas=g&&res?res.filter(c=>(c.v||c.de).goalId===g.id):[]; if(!b&&!suyas.length) return g;
      const c=b?crudas[g.id]||{j:goalJuntos(b)}:{j:goalJuntos(g)}, plano=x=>[x.k,x.id,goalResSinFecha(x.k,x.v),goalResSinFecha(x.k,x.de)], misma=!!b&&!suelta(g.id)&&goalMismosJuntos(g,b);
      // Sin nada nuevo, tal cual vino: rehacerlo sería una subida de más.
      if(misma&&c.a&&!c.t&&goalSyncEqual((c.a.res||[]).map(plano),suyas.map(plano))) return goalConJuntos(g,c.j,c.a);
      const j=misma||unidas[g.id]&&goalMismosJuntos(g,unidas[g.id])||b&&prestada(g.id)&&goalSyncEqual(meta.prestadas[g.id],c.j)?c.j:goalJuntos(g);
      return suyas.length||!goalMismosJuntos(g,j)?goalConJuntos(g,j,Object.assign(goalJuntos(g),{de:Object.assign({},j,{a:goalSyncAsentado(log,g.id)})},goalSyncMarcaId(g)?{id:goalSyncMarcaId(g)}:null,suyas.length?{res:suyas}:null)):g;
    });
    return out.some((g,i)=>g!==l[i])?out:l;
  };
  const goals=lista(data.goals), quitadas=lista(data.metasQuitadas);
  if(!res&&goals===data.goals&&quitadas===data.metasQuitadas) return data;
  return Object.assign({},data,{goals:goals},data.metasQuitadas?{metasQuitadas:quitadas}:null,
    !res?null:entero?{reservaLog:cruda.log.concat((data.reservaLog||[]).filter(esDespensa)),settings:Object.assign({},data.settings,{reservaRules:cruda.rules})}:
      {reservaLog:log,settings:Object.assign({},data.settings,{reservaRules:sinRes("rules",(data.settings||{}).reservaRules)})});
}
/* Lo que aquí queda distinto de la nube sin que un móvil viejo lo hubiera movido. Él solo sube los cuatro campos si nadie los tocó desde
   que leyó, y lo tira todo si las reservas chocan o si una reserva suya cae en una meta con otro choque. */
function goalNubeUnidas(kept,prev,remote,leida,merged,r1){
  const mapa=(a,b)=>{ const m=new Map(); (a||[]).concat(b||[]).forEach(g=>{ if(g&&g.id&&!m.has(g.id)) m.set(g.id,g); }); return m; };
  const b=mapa(kept.base,kept.apartadas), l=mapa(prev.goals,prev.metasQuitadas), r=mapa(remote.goals,remote.metasQuitadas), crudas=leida.crudas, antes=kept.crudas||{}, unidas=kept.unidas||{};
  const cruda=(m,c,id)=>c[id]?c[id].j:goalJuntos(m.get(id));
  const movio=id=>!goalSyncEqual(cruda(b,antes,id),cruda(r,crudas,id));
  // Lo que se escribió en una meta que luego se quitó aquí, un viejo ya no lo tendría. Mientras siga quitada no lo mira ninguno.
  const enLista=new Set((prev.goals||[]).map(g=>g&&g.id)), sigueQuitada=new Set(merged.apartadas.map(g=>g.id)), suya=id=>(enLista.has(id)||sigueQuitada.has(id))&&!goalMismosJuntos(l.get(id),b.get(id))&&!(unidas[id]&&goalMismosJuntos(l.get(id),unidas[id]));
  const resSuyas=!goalSyncEqual(r1.local,r1.base)&&!(kept.unidasRes&&goalSyncEqual(r1.local,kept.unidasRes)), tocadas=new Set();
  if(resSuyas) (goalResCambios(r1.base,r1.local)||[]).forEach(c=>{ if(c.v&&c.v.goalId) tocadas.add(c.v.goalId); });
  const resNube=leida.reservas||goalSyncReserves(remote), tira=r1.choque||resSuyas&&(!goalSyncEqual(resNube,kept.reservasCrudas||kept.reserves)&&!goalSyncEqual(r1.local,goalSyncSinFecha(resNube))||[...tocadas].some(id=>{
    const x=l.get(id), y=r.get(id), o=b.get(id); if(!x||!y||!o) return false;
    // Es lo que subió este móvil y llegó sin respuesta: no choca consigo mismo.
    if(unidas[id]&&!movio(id)&&goalMismosJuntos(y,unidas[id])) return false;
    return suya(id)&&movio(id)&&!goalSyncEqual(goalJuntos(x),cruda(r,crudas,id))||goalSyncCampos(x,y,o).some(k=>k!=="done"&&k!=="doneAt"&&k!=="target"&&!goalSyncMismo(x,o,k)&&!goalSyncMismo(y,o,k)&&!goalSyncMismo(x,y,k));
  }));
  const metas={};
  merged.goals.concat(merged.apartadas).forEach(g=>{
    if(!r.has(g.id)||goalMismosJuntos(g,r.get(g.id))) return;
    if(!tira&&b.has(g.id)&&l.has(g.id)&&suya(g.id)&&!movio(g.id)) return;
    metas[g.id]=goalJuntos(g);
  });
  // Las quitadas aquí que vuelven en esta lectura (`goalSyncPrestadas`), y las de antes que el otro no ha movido.
  const prestadas={}, sueltas=[];
  merged.goals.forEach(g=>{
    const a=(kept.prestadas||{})[g.id], ahora=r.has(g.id)?cruda(r,crudas,g.id):null; if(!ahora) return;
    if(a&&(kept.unaVez||[]).indexOf(g.id)>=0){ if(goalSyncEqual(a,ahora)) sueltas.push(g.id); return; }
    // Si un viejo se habría quedado con la nube entera, la tendría de vuelta y escribiría en ella como siempre.
    if(!tira&&(a?goalSyncEqual(a,ahora):b.has(g.id)&&!enLista.has(g.id)&&goalSyncEqual(r.get(g.id),b.get(g.id)))) prestadas[g.id]=ahora;
  });
  return {metas:metas,res:r1.sigue&&(tira||!resSuyas)?r1.local:null,prestadas:prestadas,sueltas:sueltas};
}
/* Lo repartido aquí a mano que se va entero en un choque de reservas. Solo quedaba en el estado guardado, que no lo enseña ninguna pantalla:
   desde la ficha no había forma de saber qué faltaba (26/12/2026). El del mes no cuenta, se vuelve a asentar solo. La quitada
   también: si vuelve por lo que hizo el otro, vuelve sin lo que se había repartido aquí. */
function goalSyncCopiaReservas(prev,merged,b,r){
  const hay=x=>[b,r].some(o=>o.log.some(y=>y&&y.id===x.id)), out=merged.conflicts.slice();
  (prev.goals||[]).concat(prev.metasQuitadas||[]).forEach(g=>{
    const n=(prev.reservaLog||[]).filter(x=>x&&x.id&&x.goalId===g.id&&x.amount>0&&!x.releaseOf&&String(x.id).indexOf("mensual|")!==0&&!hay(x)).map(x=>[x.id,typeof x.aportado==="number"?x.aportado:x.amount]);
    const queda=n.length&&merged.goals.concat(merged.apartadas).find(x=>x.id===g.id); if(!queda) return;
    const i=out.findIndex(c=>c.goalId===g.id&&c.copia&&!c.duda&&!c.copia.duda&&!c.copia.dos), c=out[i];
    if(c){
      // Un total puesto a mano se queda en su copia y con la cifra que se puso, sin los repartos de después: con ellos dentro no se veía (26/12/2026).
      const puso=goalSyncPuso(prev,g,c.copia.id,c.copia.total), suyo=!c.copia.n&&(g.marca||{}).m==="="&&puso!==c.copia.queda;
      out[i]=Object.assign({},c,{copia:Object.assign({},c.copia,suyo?{total:puso}:{n:(c.copia.n||[]).concat(n)})});
      if(!suyo) return;
    }
    out.push(Object.assign({code:"goals_reserve_lost",goalId:g.id,local:goalSyncCopy(g),copia:{id:"r"+n[n.length-1][0],total:goalSyncNum(g.saved),queda:goalSyncNum(queda.saved),n:n}},c?{notified:true}:null));
  });
  return out;
}
function goalSyncPull(prev,remote,owner,revision,dropLocal,localNewer){
  const kept=!dropLocal && prev._goalSync && prev._goalSync.owner===owner?prev._goalSync:null;
  const cruda=remote, leida=goalNubeSinMeta(goalNubeLee(remote),kept); remote=leida.data;
  let quien=""; const firma=goalFirmaLee(cruda,()=>quien=goalFirmaQuien(kept,prev,remote,cruda),kept&&kept.firma), alDia=goalFirmaAlDia(firma);
  const nube=goalSyncReserves(remote),reserves=goalSyncSinFecha(nube),baseReserves=kept&&kept.reserves?goalSyncSinFecha(kept.reserves):reserves;
  const newer=localNewer===undefined?(prev._savedAt||0)>(remote._savedAt||0):localNewer;
  const localReserves=goalSyncSinFecha(goalSyncReserves(prev)),localChanged=!goalSyncEqual(localReserves,baseReserves),remoteChanged=!goalSyncEqual(reserves,baseReserves)&&(alDia||!goalResLlevo(baseReserves,localReserves,reserves));
  const reject=!!kept && !dropLocal && localChanged && remoteChanged && !goalSyncEqual(localReserves,reserves);
  const keepLocalReserves=!dropLocal && (kept?localChanged&&!remoteChanged:newer);
  let merged,usadas,unidas={metas:{}};
  // Si lo último lo ha escrito uno viejo sin mover la cifra, tampoco vale lo que se sabía.
  const otroNuevo=!!kept&&(alDia||!quien||quien==="377")&&goalSyncOtroNuevo(kept,prev,remote);
  if(!kept){
    // Sin nada confirmado no se une: un estado entero, y sus apartadas van con él. De otro titular no entra nada.
    const de=!dropLocal && newer?prev:remote;
    merged={goals:goalSyncCopy(de.goals||[]),apartadas:goalSyncCopy(de.metasQuitadas||[]),conflicts:[]}; usadas=!!de.metasQuitadas;
  } else {
    // En la lectura del estado solo cuentan los aportes de aquí sin acuse; los demás pueden estar ya retirados y los dice la tabla de gastos.
    let uso=null; const aporte=id=>{ if(!uso) uso=metaAportes(Object.assign({},prev,{expenses:(prev.expenses||[]).filter(e=>e.metaPend)})); return !!uso[id]; };
    const lado=(goals,apartadas,reservas)=>({goals:goals||[],apartadas:apartadas||[],reservas:reservas});
    const b=lado(kept.base,kept.apartadas,baseReserves),l=lado(prev.goals,prev.metasQuitadas,localReserves),r=lado(remote.goals,remote.metasQuitadas,reserves);
    merged=mergeGoalsThreeWay(kept?kept.base:null,prev.goals,remote.goals,{b:b,l:l,r:r,choque:reject,aporte:aporte,devueltas:kept.devueltas,otroNuevo:otroNuevo,alDia:alDia,crudas:leida.crudas,
      // Con reservas nuevas en los dos lados uno de antes se queda la nube entera, y con ella la meta que había quitado.
      tira:localChanged&&!goalSyncEqual(reserves,baseReserves)&&!goalSyncEqual(localReserves,reserves)});
    if(reject){ merged.conflicts=[{code:"goals_reserve_conflict",local:goalSyncSnapshot(prev)}].concat(goalSyncCopiaReservas(prev,merged,baseReserves,reserves).filter(x=>x.copia)); if(goalSyncPierde(l,b,r,merged)) merged.conflicts[0].mano=true; }
    /* Lo apartado que ya no vale, a quien lo enseñaba o lo subió sin saber si llegaba. */
    Object.keys(leida.crudas).forEach(id=>{
      const p=leida.crudas[id].t, antes=(kept.crudas||{})[id], g=p&&(prev.goals||[]).concat(prev.metasQuitadas||[]).find(x=>x&&x.id===id);
      if(g&&(p.n.length||p.total!==p.queda)&&(antes&&!antes.t||goalSyncLleva(g,p.id))) merged.conflicts.push({code:"goals_apartado",goalId:id,local:goalSyncCopy(g),mano:true,copia:goalSyncCopy(p)});
    });
    if(!alDia) unidas=goalNubeUnidas(kept,prev,remote,leida,merged,{base:baseReserves,local:localReserves,choque:reject,sigue:keepLocalReserves});
    usadas=!!(kept.apartadas||prev.metasQuitadas||remote.metasQuitadas||merged.apartadas.length);
  }
  const conflicts=kept?goalSyncRecords(kept.conflicts):[];
  merged.conflicts.forEach(function(c){ if(!conflicts.some(function(v){ return goalSyncEqual(v,c); })) conflicts.push(c); });
  const meta={owner:owner,revision:revision||null,base:goalSyncCopy(remote.goals||[]),reserves:goalSyncCopy(nube),keepLocalReserves:keepLocalReserves,cloudOnly:reject,conflicts:goalSyncRecords(conflicts)};
  if(remote.metasQuitadas) meta.apartadas=goalSyncCopy(remote.metasQuitadas);
  if(Object.keys(leida.crudas).length) meta.crudas=goalSyncCopy(leida.crudas);
  if(leida.reservas) meta.reservasCrudas=goalSyncCopy(leida.reservas);
  if(Object.keys(unidas.metas).length) meta.unidas=goalSyncCopy(unidas.metas);
  if(unidas.res) meta.unidasRes=goalSyncCopy(unidas.res);
  if(unidas.prestadas&&Object.keys(unidas.prestadas).length) meta.prestadas=goalSyncCopy(unidas.prestadas);
  if(unidas.sueltas&&unidas.sueltas.length) meta.sueltas=unidas.sueltas;
  const devueltas=kept?[...new Set((merged.devueltas||[]).concat((kept.devueltas||[]).filter(id=>!(remote.goals||[]).some(g=>g&&g.id===id))))]:[];
  if(devueltas.length) meta.devueltas=devueltas;
  if(otroNuevo) meta.otroNuevo=true;
  if(firma.ids.length||firma.v) meta.firma=firma;
  // Lista nueva aunque valga lo mismo: quien lee decide si la conserva (`nubePuedeConservar`), porque hay cálculos de metas que dependen de la hora.
  const out={goals:merged.goals,_goalSync:kept?goalSyncConMias(meta,kept.mias,merged.goals):meta};
  // Una vez usada se escribe siempre, aunque quede vacía: sin la clave, un móvil sin actualizar devolvería la suya.
  if(usadas) out.metasQuitadas=goalSyncEqual(prev.metasQuitadas,merged.apartadas)?prev.metasQuitadas:merged.apartadas;
  return out;
}
function goalSyncAck(prev,owner,sent,expected,revision){
  const meta=prev._goalSync;
  if(meta && (meta.owner!==owner || meta.revision!==expected)) return prev;
  const firma=goalFirmaLee(sent), leida=goalNubeLee(sent); sent=leida.data;
  const ya={owner:owner,revision:revision,base:goalSyncCopy(sent.goals||[]),reserves:goalSyncCopy(goalSyncReserves(sent)),conflicts:meta?(meta.conflicts||[]):[]};
  if(sent.metasQuitadas) ya.apartadas=goalSyncCopy(sent.metasQuitadas);
  if(Object.keys(leida.crudas).length) ya.crudas=goalSyncCopy(leida.crudas);
  if(leida.reservas) ya.reservasCrudas=goalSyncCopy(leida.reservas);
  if(meta&&meta.otroNuevo) ya.otroNuevo=true;
  if(firma.ids.length) ya.firma=firma;
  const prestadas=Object.entries(meta&&meta.prestadas||{}).filter(([id,j])=>(prev.goals||[]).some(g=>g&&g.id===id)&&goalSyncEqual(j,(leida.crudas[id]||{j:goalJuntos((sent.goals||[]).find(g=>g&&g.id===id))}).j));
  if(prestadas.length) ya.prestadas=Object.fromEntries(prestadas);
  const unaVez=(meta&&meta.unaVez||[]).filter(id=>(ya.prestadas||{})[id]); if(unaVez.length) ya.unaVez=unaVez;
  return Object.assign({},prev,{_goalSync:meta?goalSyncConMias(ya,meta.mias,prev.goals||[]):ya});
}
