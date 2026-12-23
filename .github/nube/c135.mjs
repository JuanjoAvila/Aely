// C1 gemelo falso · C3 lo que dejó escrito la publicada · C5 rejilla. Publicada contra candidata, por ids. Datos inventados.
import { arbol,pon,modelo,novel,acciones,cifras,estado,serie,fila,copia,dd,r2,ym,CAND,PUB,baja,sube } from "./lib.mjs";
const V=await arbol(CAND), P=await arbol(PUB), cuenta={}; let mal=0, T="";
const ok=(b,x,ex)=>{ cuenta[T]=(cuenta[T]||0)+1; if(!b){ mal++; const g=T+x.split(" ")[0]; (globalThis.g_=globalThis.g_||{})[g]=(globalThis.g_[g]||0)+1; if(globalThis.g_[g]<5) console.log("ROJO",T,x,ex===undefined?"":JSON.stringify(ex).slice(0,420)); } };
const los=iso=>{ pon(V,iso); pon(P,iso); }, J=JSON.stringify, H=k=>`${Math.floor(k/12)}-${dd(k%12+1)}`, fin=k=>new Date(Math.floor(k/12),k%12+1,0).getDate();
const f=(id,name,amount,day,p)=>Object.assign({id,name,amount,freq:"mes",day,account:"revolut"},p);
const filasDe=(M,k)=>M.mes(k).cobros.filter(c=>c.fila).map(c=>c.fila.id);
// Lo que la publicada enseñaba y la candidata ya no enseña en ningún sitio.
const pierde=(s)=>{ const M=modelo(V,s), pr=V.rp4VistoEnBanco(s,0), ks=new Set(M.items.flatMap(x=>x.serie?x.serie.claves.concat(x.serie.mkey):(x.series||[]).flatMap(q=>q.claves))); return novel(P,s).filter(x=>!ks.has(x.key)&&!pr.some(q=>q.name===String(x.name).trim())).map(x=>x.key); };

T="C1"; {
  const h=ym(2026,9), T0="2026-09-26T10:00:00Z";
  const BASES={
    recibo:()=>estado(serie("Club Ejemplo",8,30,h-4,h,{category:"salud",obAcc:"a1"}),{fixed:[f("c","Club Ejemplo",30,8)]}),
    otroNombre:()=>estado(serie("GC RE MUSICA EJ SL",12,10.99,h-4,h,{category:"suscripciones",obAcc:"a1"}),{fixed:[f("m","Mi musica",10.99,12)]}),
    contestada:()=>estado(serie("GC RE MUSICA EJ SL",12,10.99,h-4,h,{category:"suscripciones",obAcc:"a1"}),{fixed:[f("m","Mi musica",10.99,12,{category:"suscripciones"})],subsDentro:[{id:"r1",clave:"gc re musica ej sl#1099",recibo:"m",misma:true,en:5}]}),
    subida:()=>estado([...serie("NETFLIX.COM",20,12.99,h-6,h-2,{obAcc:"a1"}),...serie("NETFLIX.COM",20,13.99,h-1,h,{obAcc:"a1"})]),
    suelta:()=>estado(serie("NETFLIX.COM",20,12.99,h-5,h,{obAcc:"a1"})),
    dosPrecios:()=>estado([...serie("Apple",3,2.99,h-5,h,{obAcc:"a1"}),...serie("Apple",17,9.99,h-5,h,{obAcc:"a1"})]),
  };
  const CLON={
    banco:e=>({ent:"sabadell"}), cuenta:e=>({obAcc:"a2",extId:"E1"}), extId:e=>({extId:"E9"}), sinExt:e=>({extId:undefined}),
    fechaDespues:e=>({date:"2026-09-25T12:00:00.000Z"}), diaSig:e=>({date:e.date.slice(0,8)+dd(+e.date.slice(8,10)+1)+e.date.slice(10)}), mesSig:e=>({date:"2026-10-"+e.date.slice(8)}),
    titulo:e=>({merchant:"Bizum de Marta"}), concepto:e=>({obName:"MARTA EJEMPLO"}), nota:e=>({note:"de Marta"}), nombreMano:e=>({merchant:"Regalo Marta",merchantEdited:true}),
    categoria:e=>({category:"super",catEdited:true}), traspaso:e=>({category:"traspaso",catEdited:true}), aMano:e=>({source:"manual"}), posible:e=>({possibleDup:true}), reciboOtro:e=>({reciboId:"no-existe"}), importe:e=>({amount:r2(e.amount+.01)}),
    otraMasCara:e=>({obAcc:"a2",extId:"E9",amount:r2(e.amount+7)}), otraMesSig:e=>({obAcc:"a2",extId:"E9",amount:r2(e.amount+7),date:"2026-10-"+e.date.slice(8)}), retenida:e=>({extId:"E9",status:"PDNG",amount:r2(e.amount+7)}), sinCuenta:e=>({obAcc:undefined,extId:"E9",amount:r2(e.amount+7)}),
  };
  for(const [bn,B] of Object.entries(BASES)) for(const [cn,C] of Object.entries(CLON)) for(const per of [undefined,"Marta Ejemplo"]) for(const sinExt of [false,true]) for(const hoy of [T0,"2026-10-26T10:00:00Z"]){
    los(hoy); const s=B(), u=s.expenses[s.expenses.length-1]; u.extId="E1"; if(per) s.profile={name:per};
    const x=copia(u); x.id="clon"; Object.assign(x,C(u)); s.expenses.push(x); s.bankTx=sinExt?[]:s.expenses.map(e=>({id:"b"+e.id,ent:e.ent,date:e.date,amount:-e.amount,name:e.obName,extId:e.extId,obAcc:e.obAcc}));
    const id=[bn,cn,per||"",sinExt?"solo prueba":"",hoy.slice(0,7)].join(" "), j0=J(s);
    ok(J(cifras(P,s))===J(cifras(V,s)),"cifras "+id); const p=pierde(s); ok(!p.length,"visible "+id,p);
    const M=modelo(V,s), ids=[]; for(let k=h-6;k<=h+2;k++) ids.push(...filasDe(M,k));
    ok(new Set(ids).size===ids.length,"cada movimiento una vez "+id,ids); ok(J(s)===j0,"no escribe "+id);
    // El clon de otro banco, de otra persona, movido o apartado no pasa a ser un cobro de la suscripción.
    if(["titulo","nombreMano","traspaso","posible"].includes(cn)) ok(ids.indexOf("clon")<0,"no es suyo "+id);
    if(["otraMasCara","otraMesSig","retenida","sinCuenta"].includes(cn)){ ok(ids.indexOf("clon")<0,"no es suyo "+id); const s0=copia(s); s0.expenses=s0.expenses.filter(e=>e.id!=="clon"); const M0=modelo(V,s0);
      [h,h+1,h+2].forEach(k=>ok(M.mes(k).total===M0.mes(k).total,"el mes no cambia "+id+" "+H(k),[M0.mes(k).total,M.mes(k).total])); }
    if(cn==="banco"&&bn==="suelta") ok(ids.filter(q=>q!=="clon").length===6,"no quita los de verdad "+id,ids);
  }
}

T="C3"; {
  const T0="2026-09-26T10:00:00Z", h=ym(2026,9);
  const S=()=>estado([...serie("NETFLIX.COM",20,12.99,h-5,h),...serie("Club Ejemplo",8,30,h-5,h,{category:"salud"}),...serie("Vodafone",15,45,h-5,h,{category:"telefonia"}),...serie("Revista Ejemplo",31,9.99,h-6,h,{},2),...serie("Nube Ejemplo",1,2.99,h-5,h,{category:"suscripciones"})],{fixed:[f("mo","Movil Ejemplo",45,15,{account:"sabadell"})]});
  const HACE=[
    ["nada",()=>{}], ["a Recibos",(a,b)=>novel(P,b.s).forEach(x=>acciones(P,b).recibos(x,String(x.amount)))], ["baja",(a,b)=>acciones(P,b).baja(novel(P,b.s)[0])],
    ["no es",(a,b)=>acciones(P,b).no(novel(P,b.s)[1])], ["las tres",(a,b)=>{ const l=novel(P,b.s); acciones(P,b).recibos(l[0],String(l[0].amount)); acciones(P,b).baja(l[1]); acciones(P,b).no(l[2]); }]];
  const dec=s=>J([(s.fixed||[]).map(x=>[x.id,x.name,x.amount,x.day,x.freq,x.months]).sort(),Object.keys(s.subsBaja||{}).sort().map(k=>[k,s.subsBaja[k]]),(s.subsDismissed||[]).slice().sort()]);
  for(const [q,F] of HACE){
    los(T0); const b={s:S()}; F(null,b); const s1=copia(P.slimForCloud(b.s)); s1.expenses=copia(b.s.expenses);
    ok(J(cifras(P,s1))===J(cifras(V,s1)),"cifras "+q); ok(dec(s1)===dec(b.s),"decisiones "+q);
    const vis=novel(P,s1).map(x=>x.key); ok(!pierde(s1).length,"visible "+q,pierde(s1));
    const M=modelo(V,s1); ok(M.items.filter(x=>x.baja).length===Object.keys(s1.subsBaja||{}).length,"la baja sigue de baja "+q);
    (s1.subsDismissed||[]).forEach(k=>ok(!M.items.some(x=>x.serie&&x.serie.claves.includes(k)),"lo apartado no vuelve "+q,k));
    // La candidata contesta; ocho lecturas alternando versión sobre la misma nube; publicada, y regreso.
    const nube={}, m={s:s1}; sube(P,m,nube); los("2026-09-26T11:00:00Z"); baja(V,m,nube);
    const box={s:m.s}, sub=modelo(V,box.s).items.find(x=>x.fijo||x.nombre==="Club Ejemplo"||x.nombre==="Nube Ejemplo"); if(sub) acciones(V,box).recibo(sub,"recibo"); acciones(V,box).dentro({nombre:"Video",cat:"suscripciones",dentro:{nueva:true}},{id:"mo",name:"Movil Ejemplo"});
    m.s=box.s; const otro={s:copia(s1)}; let e0=null, d0=null, sd=J(m.s.subsDentro);
    for(let i=0;i<8;i++){ los(`2026-09-26T${12+i}:00:00Z`); const c=i%2?P:V, mm=i%2?otro:m; baja(c,mm,nube); if(i%4===3) mm.s=Object.assign({},mm.s,{budget:mm.s.budget+1,_savedAt:c.__ahora}); sube(c,mm,nube);
      if(i<1) continue; const ci=copia(cifras(c,mm.s)), d=dec(mm.s); delete ci.x; if(e0==null){ e0=J(ci); d0=d; } ok(J(ci)===e0,"no alterna "+q+" "+i); ok(d===d0,"decisiones quietas "+q+" "+i,[d0,d]); ok(J(mm.s.subsDentro)===sd,"respuestas intactas "+q+" "+i); }
    const pu={s:Object.assign({},copia(P.slimForCloud(m.s)),{expenses:m.s.expenses})}; ok(J(cifras(P,pu.s))===J(cifras(V,m.s)),"vuelta a la publicada "+q);
    acciones(P,pu); pu.s=Object.assign({},pu.s,{fixed:pu.s.fixed.map(x=>Object.assign({},x))}); ok(J(modelo(V,pu.s).items.map(x=>x.key).sort())===J(modelo(V,m.s).items.map(x=>x.key).sort()),"regreso "+q);
  }
  // El límite de antes: `subsBaja` y `subsDismissed` sin base común, publicada y candidata iguales.
  for(const c1 of [P,V]) for(const c2 of [P,V]){ los(T0); const nube={}, a={s:S()}, b={s:S()}; const l=novel(P,a.s); acciones(P,a).baja(l[0]); b.s._savedAt=2; acciones(P,b).no(l[1]);
    sube(c1,a,nube); baja(c2,b,nube); sube(c2,b,nube); baja(c1,a,nube); const r=dec(a.s)+dec(b.s); if(c1===P&&c2===P) globalThis.__r=r; ok(r===globalThis.__r,"sin base, igual que la publicada",[c1.cand,c2.cand,r,globalThis.__r]); }
  // Los dos móviles pasan la misma a Recibos sin red: cuántos recibos quedan en cada versión.
  const dos=c=>{ los(T0); const nube={}, a={s:S()}, b0={s:S()}; const g=(m)=>{ if(c.cand) acciones(c,m).recibo(modelo(c,m.s).items.find(x=>x.nombre==="Club Ejemplo"),"recibo"); else { const x=novel(c,m.s).find(x=>x.name==="Club Ejemplo"); acciones(c,m).recibos(x,String(x.amount)); } };
    sube(c,a,nube); baja(c,b0,nube); g(a); los("2026-09-26T11:00:00Z"); g(b0); for(let i=0;i<2;i++){ baja(c,a,nube); sube(c,a,nube); baja(c,b0,nube); sube(c,b0,nube); } baja(c,a,nube); return [a,b0].map(m=>m.s.fixed.filter(x=>x.name==="Club Ejemplo").length); };
  const dp=dos(P), dv=dos(V); console.log("dos recibos sin red: publicada",dp,"candidata",dv); ok(Math.max(...dv)<=Math.max(...dp),"dos recibos: no peor",[dp,dv]);
}

T="C5"; {
  const FR=[["mes",1,null],["bimestral",2],["trimestral",3],["semestral",6],["anual",12]], CIC=[null,27,28,29,30,31];
  for(const hk of [ym(2026,2),ym(2026,6),ym(2026,12),ym(2027,1),ym(2027,2)]) for(const dia of [1,2,5,17,28,29,30,31]) for(const [fr,p] of FR) for(const cic of CIC) for(const modo of ["","soloMes","pausa","dos","tres","prueba","schedule","antes","despues","restar","plazos"]){
    if(modo&&cic&&cic!==28) continue; if(p>1&&modo&&!["","soloMes","antes"].includes(modo)) continue;
    const m0=hk%12+1, months=p>1?Array.from({length:12/p},(_,i)=>(m0-1+i*p)%12+1).sort((a,b)=>a-b):undefined, d=k=>Math.min(dia,fin(k)), hd=Math.min(fin(hk),Math.max(1,d(hk)));
    const x=f("r","NETFLIX.COM",12.99,dia,{freq:fr==="anual"?"anual":fr,category:"suscripciones"}); if(months) x.months=months;
    const ex=[]; for(let k=hk-Math.max(6,p*2);k<=hk;k+=p>1?1:1){ if((hk-k)%p) continue; if(modo==="pausa"&&k===hk-1) continue; if(modo==="prueba"&&k<hk-2) continue; if(modo==="antes"&&k===hk) continue; ex.push(fila("NETFLIX.COM",H(k)+"-"+dd(d(k)),12.99,{id:"p"+k})); }
    if(modo==="dos"||modo==="tres") ex.push(fila("NETFLIX.COM",H(hk)+"-"+dd(d(hk)),5,{id:"q1"})); if(modo==="tres") ex.push(fila("NETFLIX.COM",H(hk)+"-"+dd(d(hk)),7,{id:"q2"}));
    if(modo==="soloMes") x.soloMes={[hk+2]:{day:Math.min(28,dia+3)}};
    if(modo==="plazos") Object.assign(x,{freq:"anual",amount:300,months:[(m0)%12+1,(m0+1)%12+1].sort((a,b)=>a-b),schedule:[{m:(m0)%12+1,day:dia,amount:180},{m:(m0+1)%12+1,day:Math.max(1,dia-1),amount:120}]});
    if(modo==="restar") x.descuento={modo:"restar",amount:3};
    const deb=modo==="schedule"?[{id:"d",name:"Plazos Ejemplo",balance:300,monthly:100,day:dia,account:"revolut",schedule:[{date:H(hk+1)+"-"+dd(d(hk+1)),amount:100},{date:H(hk+2)+"-"+dd(d(hk+2)),amount:200}]},{id:"d2",name:"Sin plazo",balance:120,monthly:50,account:"revolut"},{id:"d3",name:"Coche Ejemplo",balance:900,monthly:200,day:dia,balloon:300,account:"revolut"}]:[];
    const set={expenseBanks:["revolut","sabadell"]}; if(cic) Object.assign(set,{cycleMode:"payroll",payday:cic,period:"cycle"});
    const nom=cic?[-1,0].map(q=>fila("Nomina Ejemplo",H(hk+q)+"-"+dd(Math.min(cic,fin(hk+q))),-1500,{category:"ingreso",id:"n"+q})).filter(e=>e.date.slice(0,10)<=H(hk)+"-"+dd(hd)):[];
    for(const con of [true,false]){
      const s=estado(ex.concat(nom),{fixed:con?[x]:[],debts:deb,settings:set}); los(H(hk)+"-"+dd(hd)+"T09:00:00Z"); const id=[H(hk),"día",dia,fr,cic||"natural",modo,con?"en Recibos":"suelta"].join(" ");
      ok(J(cifras(P,s,2,3))===J(cifras(V,s,2,3)),"cifras "+id); ok(!pierde(s).length,"visible "+id,pierde(s));
      const M=modelo(V,s), ids=[]; for(let k=hk-Math.max(6,p*2);k<=hk;k++) ids.push(...filasDe(M,k)); ok(new Set(ids).size===ids.length,"una vez "+id,ids);
      if(con&&modo!=="plazos") ex.filter(e=>e.id[0]==="p").forEach(e=>ok(ids.includes(e.id),"el cobro sale "+id,[e.id,ids]));
      // De aquí a 12 meses: como mucho un cobro previsto por mes, y los que toca según su periodo.
      if(con){ const PL=k=>r2(V.planChargesMonth(s,k%12+1,Math.floor(k/12),0).pendingBills.filter(z=>z.id==="fixed_r").reduce((t,z)=>t+z.amount,0)); for(let k=hk+1;k<=hk+12;k++){ const c=M.mes(k).cobros.filter(c=>c.item.fijo&&!c.pag); ok(r2(c.reduce((t,z)=>t+(z.imp||0),0))===PL(k),"como en Plan "+id+" "+H(k),[c.map(z=>z.imp),PL(k)]); } }
      if(con&&modo!=="soloMes"&&modo!=="plazos") for(let k=hk+1;k<=hk+12;k++){ const c=M.mes(k).cobros.filter(c=>c.item.fijo&&!c.pag), q=(k-hk)%p===0?1:0; ok(c.length===q,"previsto "+id+" "+H(k),[c.length,q]); if(q&&c[0]) ok(c[0].dia===d(k),"día "+id+" "+H(k),[c[0].dia,d(k)]); }
      if(con&&modo==="soloMes"&&p===1){ const c=M.mes(hk+1).cobros.filter(c=>!c.pag); ok(c.length===1&&c[0].dia===Math.min(28,dia+3),"solo ese mes "+id,c.map(z=>z.dia)); }
      const a=P.rp4VistoEnBanco(s,0), b=V.rp4VistoEnBanco(s,0), men=q=>q.amount/(q.months?12/q.months.length:q.freq==="año"?12:1); b.forEach(q=>{ const o=a.find(z=>z.name===q.name); ok(!o||men(q)<=men(o)+.005,"propuesta "+id,[q,o]); });
    }
  }
}
console.log(J(globalThis.g_||{})); console.log(J(cuenta),"rojos",mal); process.exitCode=mal?1:0;
