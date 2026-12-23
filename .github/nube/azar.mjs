// C2 y C5 al azar contra la publicada: node azar.mjs [casos] [semilla] [cuentas]. Con «cuentas», cada serie lleva su cuenta y hay cobros sueltos del mismo comercio en otra, retenidos o sin cuenta. Datos inventados.
import { arbol,pon,modelo,novel,acciones,cifras,estado,copia,ym,dd,r2,fila,CAND,PUB } from "./lib.mjs";
const N=+process.argv[2]||6000, S0=+process.argv[3]||1, CTAS=process.argv[4]==="cuentas"; const V=await arbol(CAND), P=await arbol(PUB);
let s0; const rnd=()=>{ s0=(s0*1664525+1013904223)>>>0; return s0/4294967296; }, de=l=>l[Math.floor(rnd()*l.length)], ent=(a,b)=>a+Math.floor(rnd()*(b-a+1));
const fin=k=>new Date(Math.floor(k/12),k%12+1,0).getDate(), iso=(k,d)=>`${Math.floor(k/12)}-${dd(k%12+1)}-${dd(d)}`;
const NOM=[["NETFLIX.COM","ocio"],["Spotify AB","suscripciones"],["Club Ejemplo","salud"],["Seguro Ejemplo","seguros"],["Vodafone","recibos"],["Revista Ejemplo","ocio"],["Nube Ejemplo","suscripciones"],["Apple","ocio"],["AGUAS EJEMPLO","agua"]];
const PASO={mes:1,bim:2,tri:3,sem:6,anual:12};
const cuenta={}, peor={}, mejor={}, ej={}; const sube=(o,k)=>{ o[k]=(o[k]||0)+1; };
const pon2=iso=>{ pon(V,iso); pon(P,iso); };
const anota=(k,id,ex)=>{ sube(peor,k); (ej[k]=ej[k]||[]).length<4&&ej[k].push(id+" "+JSON.stringify(ex)); };
for(let i=0;i<N;i++){
  s0=(S0*7919+i*104729)>>>0; for(let q=0;q<5;q++) rnd();
  const hk=ym(2026,ent(1,12)), hd=ent(1,fin(hk)), hoy=iso(hk,hd), filas=[], futuro=[], intrusos={}, series=[], fixed=[];
  const nom=NOM.slice().sort(()=>rnd()-.5).slice(0,ent(1,4));
  nom.forEach(([n,cat],j)=>{
    const p=de(["mes","mes","mes","mes","bim","tri","sem","anual","semana"]), dia=de([1,2,5,17,27,28,29,30,31,ent(1,31)]), imp0=de([4.99,9.99,12.99,29.9,45.5,120]), ban=de(["revolut","revolut","sabadell"]), mano=rnd()<.15?{source:"manual"}:{};
    const pausa=rnd()<.12, subida=rnd()<.25, desliza=rnd()<.35, prueba=rnd()<.08, dos=rnd()<.07, ser={n,p,dia,real:[]}, cta=CTAS?de(["a1","a1","a2",undefined]):undefined;
    const una=(k,d,a)=>{ const f=fila(n,iso(k,d),a,Object.assign({category:cat,ent:ban},cta?{obAcc:cta}:{},mano)), t=String(f.date).slice(0,10); (t<=hoy?filas:futuro).push(f); ser.real.push({k,d,a,f}); };
    if(p==="semana"){ const b=ent(0,6); for(let q=-70;q<70;q+=7){ const D=new Date(Date.UTC(Math.floor(hk/12),hk%12,hd+q+b)); una(D.getUTCFullYear()*12+D.getUTCMonth(),D.getUTCDate(),imp0); } }
    else for(let k=hk-Math.max(8,PASO[p]*3)-(PASO[p]>1?ent(0,PASO[p]-1):0);k<=hk+3;k+=PASO[p]){
      if(pausa&&k===hk-2) continue;
      let d=Math.min(dia,fin(k)), kk=k; if(desliza){ d+=ent(0,2); if(d>fin(k)){ d-=fin(k); kk=k+1; } }
      const a=prueba&&k<hk-6?0:subida&&k>=hk-1?r2(imp0*1.1):imp0; if(!a) continue;
      una(kk,d,a); ser.real[ser.real.length-1].mes=k; if(dos) una(kk,Math.min(fin(kk),d+1),r2(imp0+3));
    }
    series.push(Object.assign(ser,{dos,desliza,imp0}));
    // El intruso: de uno a tres cobros del mismo comercio que NO son de esta serie. La verdad (ser.real) no los lleva.
    if(CTAS&&cta&&rnd()<.5){ const x=de([{obAcc:"a9"},{obAcc:"a9",ent:"sabadell"},{obAcc:cta,status:"PDNG"},{obPending:true,obAcc:cta}]), a=r2(imp0*de([.6,.85,1.2,1.54])), q0=ent(1,x.obAcc==="a9"?3:1); sube(cuenta,"con intruso x"+q0);
      for(let q=0;q<q0;q++){ const k=hk-q, f=fila(n,iso(k,Math.min(fin(k),dia+ent(0,3))),a,Object.assign({category:cat,ent:ban},x)); if(String(f.date).slice(0,10)<=hoy){ filas.push(f); intrusos[f.id]=n; } } }
    if(rnd()<.06) fixed.push({id:"g"+j,name:de(["Seguro Hogar","Club de Campo","Agua del Norte"]),amount:33.3,freq:"mes",day:9,account:"sabadell"});
    if(rnd()<.15) fixed.push({id:"f"+j,name:n,amount:imp0,freq:{mes:"mes",bim:"bimestral",tri:"trimestral",sem:"semestral",anual:"anual",semana:"semana"}[p],day:dia,account:"revolut"});
  });
  for(let q=ent(0,6);q>0;q--) filas.push(fila(de(["Tienda Uno","Bar Dos","Mercado Tres"]),iso(hk-ent(0,3),ent(1,28)),ent(3,80),{category:"otros"}));
  const ok=filas.filter(f=>f.date.slice(0,10)<=hoy); pon2(hoy+"T18:00:00Z");
  const s=estado(ok,{fixed}); if(rnd()<.2) s.subsDismissed=[V.catKey?V.catKey(nom[0][0]):nom[0][0].toLowerCase()]; const id=`#${i} ${hoy} ${nom.map((x,q)=>x[0]+"/"+series[q].p+"/"+series[q].dia+(series[q].desliza?"~":"")+(series[q].dos?"x2":"")).join(", ")}`;
  sube(cuenta,"estados");
  // 1. Mirar no cambia nada fuera, y las dos dan las mismas cifras con los mismos ids.
  const antes=JSON.stringify(s), a=JSON.stringify(cifras(P,s)), M=modelo(V,s); [0,1,2,-1].forEach(q=>M.mes(hk+q)); const b=JSON.stringify(cifras(V,s));
  if(a!==b) anota("cifras de fuera",id,[]); if(JSON.stringify(s)!==antes) anota("mirar escribe",id,[]);
  // 2. Lo que se veía en Suscripciones sigue: en el calendario, en un recibo o propuesto en Recibos.
  const vis=novel(P,s), prop=V.rp4VistoEnBanco(s,0), claves=new Set(M.items.flatMap(x=>x.serie?x.serie.claves.concat(x.serie.mkey):(x.series||[]).flatMap(q=>q.claves)));
  vis.forEach(x=>{ sube(cuenta,"visibles antes"); if(!claves.has(x.key)&&!prop.some(q=>q.name===String(x.name).trim())&&!(M.series||[]).length) anota("desaparece",id,[x.key,x.per,x.amount]); });
  // 2 bis. El intruso no se mezcla con los cobros de verdad ni pone su precio en una serie que no es la suya.
  if(CTAS) M.items.forEach(x=>{ if(!x.serie) return; const f=x.serie.filas, n=f.filter(r=>intrusos[r.e.id]).length; if(n&&n<f.length) anota("intruso dentro",id,f.map(r=>[r.e.obAcc,r.e.status,r.amount])); sube(cuenta,"series miradas"); });
  // 3. Propuestas de Recibos: ninguna más alta al mes que en la publicada, y las de antes siguen.
  const men=q=>q.freq==="año"?q.amount/12:q.freq==="bimestral"?q.amount/2:q.amount, pp=P.rp4VistoEnBanco(s,0);
  prop.forEach(q=>{ const o=pp.find(z=>z.name===q.name&&z.bank===q.bank&&Math.abs(z.day-q.day)<1); sube(cuenta,"propuestas"); if(o&&men(q)>men(o)+.005) anota("propuesta más alta",id,[q,o]); });
  pp.forEach(o=>{ if(!prop.some(q=>q.name===o.name)) anota("propuesta perdida",id,[o]); });
  const ip=P.pr6Importables(s), iv=V.pr6Importables(s); iv.forEach(q=>{ const o=ip.find(z=>z.name===q.name); if(!o||q.amount>o.amount+.005) anota("importable de más",id,[q,o]); }); 
  // 4. Pasar a Recibos con cada una y seguir tres meses de cobros: cada mes, pagado + por pagar = lo que cobra el banco.
  const x=vis[Math.floor(rnd()*vis.length)], it=x&&M.items.find(q=>q.serie&&(q.serie.claves.indexOf(x.key)>=0)&&!q.baja);
  if(it){
    const ser=series.find(q=>q.n===x.name||V.catKey(q.n)===V.catKey(x.name)); if(!ser||ser.dos) continue;
    const corre=(c,box,nid)=>{ const o={}; for(let q=1;q<=3;q++){ const k=hk+q; for(const d of [Math.min(3,fin(k)),fin(k)]){ pon(c,iso(k,d)+"T20:00:00Z");
        const e=ok.concat(futuro.filter(f=>f.date.slice(0,10)<=iso(k,d))), st=Object.assign({},box.s,{expenses:e}), pl=c.planChargesMonth(st,k%12+1,Math.floor(k/12),d);
        const tot=pl.pendingBills.concat(pl.paidBills).filter(z=>z.id==="fixed_"+nid).reduce((t,z)=>t+z.amount,0); o[q+"/"+(d===3?"i":"f")]=r2(tot); } } return o; };
    pon2(hoy+"T18:00:00Z"); const bp={s:copia(s)}, bv={s:copia(s)}; acciones(P,bp).recibos(x,String(x.amount)); acciones(V,bv).recibo(it,"sub");
    const fp=bp.s.fixed[bp.s.fixed.length-1], fv=bv.s.fixed[bv.s.fixed.length-1];
    const op=corre(P,bp,fp.id), ov=corre(V,bv,fv.id); sube(cuenta,"pasadas a Recibos");
    for(let q=1;q<=3;q++) for(const m of ["i","f"]){ const k=hk+q, su=g=>r2(ser.real.filter(z=>g(z)===k).reduce((t,z)=>t+z.a,0)), real=su(z=>z.mes==null?z.k:z.mes), real2=su(z=>z.k), key=q+"/"+m, cerca=(a,b)=>Math.abs(a-b)<=b*.101+.011, D=(k,d)=>Math.floor(Date.UTC(Math.floor(k/12),k%12,Math.min(d,fin(k)))/864e5),
        toca=(f,k)=>f.freq==="semana"?false:!(f.months&&f.months.length)?f.freq==="mes":f.months.indexOf(k%12+1)>=0,
        // Bien si casa con el mes del recibo o el del cobro, o si lo previsto y lo cobrado distan 4 días o menos (31 y 2). El precio nuevo no lo adivina nadie.
        mal=(o,f)=>!cerca(o[key],real)&&!cerca(o[key],real2)&&!(f.day&&(o[key]>0?ser.real.some(z=>Math.abs(D(z.k,z.d)-D(k,f.day))<=4&&cerca(o[key],z.a))
          :ser.real.filter(z=>z.k===k).every(z=>[k-1,k+1].some(j=>toca(f,j)&&Math.abs(D(j,f.day)-D(z.k,z.d))<=4)))), ep=mal(op,fp), ev=mal(ov,fv);
      if(ev&&!ser.desliza&&ser.p!=="semana") sube(cuenta,"mal sin retrasos ("+ser.p+")"), ej.sinr=ej.sinr||[], ej.sinr.length<5&&ej.sinr.push(id+JSON.stringify({key,real,nueva:[ov[key],fv.day,fv.amount,fv.freq,fv.months],pub:op[key],ser:ser.n}));
      sube(cuenta,"meses mirados"); if(ep) sube(cuenta,"mal en la publicada"); if(ev) sube(cuenta,"mal en la nueva"), sube(cuenta,"mal en la nueva ("+ser.p+(ser.desliza?", con retraso":"")+")");
      if(ev&&!ep) anota("mes peor ("+ser.p+")",id,{key,real,pub:[op[key],fp.day,fp.amount,fp.freq],nueva:[ov[key],fv.day,fv.amount,fv.freq],ser:ser.n}); else if(ep&&!ev) sube(mejor,"mes mejor ("+ser.p+")"); }
  }
}
console.log(JSON.stringify({cuenta,peor,mejor},null,1)); Object.entries(ej).forEach(([k,l])=>{ console.log("== "+k); l.forEach(z=>console.log("  "+z.slice(0,520))); });
process.exitCode=Object.keys(peor).length?1:0;
