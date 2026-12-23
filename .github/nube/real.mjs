// node real.mjs <raiz nueva> <raiz publicada> : la tabla 2 con las respuestas GUARDADAS por el código nuevo (sin simular nada).
import fs from "node:fs"; import {motor,estado} from "./motor.mjs"; import {CASOS} from "./casos.mjs";
const N=await motor(process.argv[2]), V=await motor(process.argv[3]), mal=[]; let T0=Date.parse("2026-11-21T10:00:00Z");
const n=v=>v==null?"—":String(v), cinco=a=>a?a.replace(/^(\S+) (\d+)\/(\d+)\/.*/,(_, i,d,m)=>`${i} ${d}/${m}`):"sin ancla";
const txt=(o,c)=>[o.entra,o.libre,o.gasIng,o.gastado,o.inicio,o.widget].map(n).join("/")+(c?` ${n(o.cobro)} ${cinco(o.ancla)} ${n(o.incs)}`:"");
const c=N.c, clon=x=>JSON.parse(JSON.stringify(x)), num={peor:0,igual:0,mejor:0};
const reloj=(t,f)=>{const r=Date.now;Date.now=()=>t;try{return f();}finally{Date.now=r;}};
const preg=(s,t)=>reloj(t,()=>c.nominaPreguntas(s,t));
const dice=(s,id,v,t)=>{const de=i=>i&&s.expenses.find(x=>x.id===i); return Object.assign({},s,c.nominaDice(s,de(id),{r:v.r,n:de(v.n),s:de(v.s),x:(v.x||[]).map(de)},t));};
const HOY=Date.parse("2026-11-21T11:00:00Z");
let nPreg=0,filas=0;
for(const x of CASOS) for(const ciclo of [false,true]) for(const modo of ["split","net"]){
  filas++; const ahora=x.ahora||HOY, k=`${x.n} ${ciclo?"ciclo":"mes"}-${modo}`, di=t=>mal.push(k+": "+t+"  ["+x.k+"]");
  let s=clon(estado(x.filas,ciclo,modo,x.over)); const h=/^H\. /.test(x.sec);
  const pub=V.mide(s,ahora), sin=N.mide(s,ahora), q=preg(s,ahora), pide=q.map(y=>y.e.id).sort().join("+");
  if(txt(pub,ciclo)!==txt(sin,ciclo)) di(`SIN contestar cambia: ${txt(pub,ciclo)} -> ${txt(sin,ciclo)}`);
  if(!sin.fotoIgual) di("toca los datos");
  if(q.length&&sin.sug!=null) di("D6: propone "+sin.sug);
  if(!q.length&&!h&&sin.sug!==pub.sug) di(`límite ${pub.sug} -> ${sin.sug}`);
  if(h) continue;
  const base=q.length>0; if(modo==="split"&&!ciclo&&base) nPreg++;
  if(x.p==="sí"){ if(!base) di("debía preguntar"); else if(x.pe&&pide!==x.pe.join("+")) di("pregunta "+pide+", debía "+x.pe); }
  if(x.p==="no"&&base) di("no debía preguntar y pregunta "+pide);
  if(!/^contestada|espera/.test(x.p)) continue;
  // Las respuestas, por el mismo camino que la pantalla.
  if(x.fuera.length||x.veto){
    const conBorrada=clon(s), quitar=s.deleted; conBorrada.deleted=[];
    let r=conBorrada;
    for(const id of x.fuera.filter(i=>/^e/.test(i))){ const suf=id.replace(/^e/,""), sal=x.filas.some(f=>f.id==="s"+suf)?"s"+suf:null;
      r=dice(r,id,{r:"si",n:x.nomina,s:sal},T0+=1000); }
    if(x.veto) r=dice(r,x.veto,{r:"no"},T0+=1000);
    r.deleted=quitar; const d=N.mide(r,ahora);
    const pq=preg(r,ahora).map(y=>y.e.id+":"+y.tipo).join("+");
    if(x.fuera.length||x.vz){ if(txt(d,ciclo)!==x.z[+ciclo]) di(`a mano ${x.z[+ciclo]}, sale ${txt(d,ciclo)}`); }
    else if(txt(d,ciclo)!==txt(pub,ciclo)) di(`debía quedar como la publicada ${txt(pub,ciclo)}, sale ${txt(d,ciclo)}`);
    if(/sigue/.test(x.p)?pq!==x.pe.map(i=>i+":llegada").join("+"):pq) di("tras contestar pregunta "+(pq||"nada"));
    const widgetOK=d.widget===d.inicio||typeof d.widget==="string"; if(!widgetOK) di(`WIDGET ${d.widget} e Inicio ${d.inicio}`);
    num[txt(d,ciclo)===txt(pub,ciclo)?"igual":(x.fuera.length||x.vz)&&txt(d,ciclo)===x.z[+ciclo]?"mejor":"peor"]++;
    // Deshacer todo: como si nada, y vuelve a preguntar.
    let u=r; for(let i=0;i<8;i++){ const g=u.expenses.map(f=>c.nominaDicha(u,f)).find(Boolean); if(!g) break; const p=c.nominaDeshace(u,g.e,T0+=1000); u=Object.assign({},u,p); }
    if(txt(N.mide(u,ahora),ciclo)!==txt(pub,ciclo)) di(`deshacer: ${txt(N.mide(u,ahora),ciclo)}`);
  } else num.igual++;
}
console.log("medidas",filas,"casos que preguntan",nPreg,"contestadas",JSON.stringify(num),"desajustes",mal.length+"\n"+mal.join("\n")); process.exitCode=mal.length?1:0;
