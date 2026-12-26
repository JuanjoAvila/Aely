// uso: node run.mjs <modo> <desde> <cuantas|lista> [mez]
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const st=globalThis.setTimeout; globalThis.setTimeout=(f,ms,...a)=>ms?st(f,ms,...a):setImmediate(f,...a);
const lg=console.log; console.log=(...a)=>String(a[0]).startsWith("toast:")||lg(...a);
const S=path.resolve(import.meta.dirname,"..");
const fxFile=path.join(S,"base","tests","helpers","_mio.mjs");
const ERR=globalThis.__ERR=[];
if(!fs.existsSync(fxFile)){let t=fs.readFileSync(path.join(S,"base","tests","helpers","metas-moviles-fixture.mjs"),"utf8");
  const a='.catch(() => {}); await espera(); };';const n=t.split(a).length-1;
  t=t.split(a).join('.catch((e) => { globalThis.__ERR.push(String(e && e.stack || e)); }); await espera(); };');
  t=t.replace('catch (error) { return { data: null, error }; }','catch (error) { if (!/sin red|respuesta perdida|repetida/.test(error.message)) globalThis.__ERR.push("sdk "+error.message); return { data: null, error }; }');
  t=t.replace('.catch(() => ({ fallo: true }))','.catch((e) => { globalThis.__ERR.push("push "+String(e && e.stack || e)); return { fallo: true }; })');
  if(n<2)throw new Error("parche "+n); fs.writeFileSync(fxFile,t);}
const fx=await import(pathToFileURL(fxFile));
const V={base:fx.leeFuentes(path.join(S,"base")),nuevo:fx.leeFuentes(process.env.CHG),prod:fx.leeFuentes(path.join(S,"prod")),v330:fx.leeFuentes(path.join(S,"v330"))};
const [modo,d0,c0,mz]=process.argv.slice(2);
let src=fs.readFileSync(path.join(import.meta.dirname,"nuevos.mjs"),"utf8");
src=src.slice(src.indexOf("const {DUENO"),src.indexOf("V.base=V[14]"));
const rep=(a,b)=>{if(!src.includes(a))throw new Error("no "+a);src=src.replace(a,b);};
rep('[desde,cuantas]=','[_d,_c]=');rep('FIJAR=process.argv[5]==="todo"','FIJAR=MODO==="todo"');
src=src.split("process.argv[5]").join("MODO");
// foto de las cifras tras cada sincronizacion y de las cantidades escritas a mano
rep("if(TR)console.log('   tras sync'","traza.push(cifras(sv,ms));if(TR)console.log('   tras sync'");
rep('else if(o==="fija"||o==="fijalee")m.edita("v",{saved:String(m.estado().goals.find(x=>x.id==="v").saved+imp(k))}),hechos.add(k);',
 'else if(o==="fija"||o==="fijalee"){const v=m.estado().goals.find(x=>x.id==="v").saved+imp(k);m.edita("v",{saved:String(v)}),hechos.add(k);puestos.push({i,k,v:Math.round(v*100)/100});}');
rep('const hechos=new Set(),apG=new Set();let notas=[];','const hechos=new Set(),apG=new Set(),traza=[],puestos=[];let notas=[];');
rep('return{estados:',`traza.push(cifras(sv,ms));
  const toasts=ms.map(m=>m.avisos.map(String)),cola=ms.map(m=>m.c.goalAvisosLee?m.c.goalAvisosLee(DUENO).cola.map(x=>[x.tipo,x.goalId,x.desde]):[]),cop=ms.map(m=>m.c.goalAvisosLee?m.copias("v"):[]),copO=ms.map(m=>m.c.goalAvisosLee?m.copias("o"):[]);
  const marcaF=ms.some(m=>m.estado().goals.some(g=>g.marca&&g.marca.f))||(sv.fila.data.goals||[]).some(g=>g.marca&&g.marca.f);
  const mira=ms.map(m=>{try{return m.c.goalAvisosLee?m.mira():[];}catch(e){ERR.push("mira "+e.stack);return["ERR"];}});
  return{traza,puestos,toasts,cola,cop,copO,mira,marcaF,estados:`);
const cifras=(sv,ms)=>{const de=d=>[(d.goals||[]).map(g=>g.id+":"+g.saved).sort(),(d.metasQuitadas||[]).map(g=>g.id+":"+g.saved).sort(),(d.reservaLog||[]).map(l=>l.goalId+":"+l.amount).sort(),(d.accounts||[]).map(a=>a.balance),(d.expenses||[]).map(e=>e.importe+":"+(e.goalId||""))];
  return JSON.stringify([de(sv.fila.data),ms.map(m=>de(m.estado())),sv.gastos.map(g=>g.importe+":"+(g.meta_id||g.goal_id||""))]);};
const azar=s=>{let a=s>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};};
const {guion,corre}=new Function("fx","V","azar","MODO","cifras","ERR",src+";return{guion,corre};")(fx,V,azar,modo,cifras,ERR);
const seeds=c0==="lista"?d0.split(",").map(Number):Array.from({length:+c0},(_,i)=>+d0+i);
const T={historias:0},EJ=[];const suma=(k,n=1,ej)=>{T[k]=(T[k]||0)+n;if(ej&&EJ.filter(e=>e.k===k).length<(/PEOR|cambia/.test(k)?40:3))EJ.push(Object.assign({k},ej));};
const cents=x=>Math.round(x*100);
const bit=(v,k)=>{let c=cents(v)-5000000;return c>0&&Math.floor(c/4**k)%4>0;};
const BASEC=5000000;

// Suma correcta: todo lo que se aporto o fijo (cada importe es un digito en base 4). Se compara digito a digito y por distancia al total.
const dig=v=>{const q={};let c=cents(v)-BASEC;if(c<0)return null;for(let i=0;c;i++,c=Math.floor(c/4))if(c%4)q[i]=c%4;return q;};
const PARES=mz==="nn"?[["nuevo","nuevo"]]:[[mz,"nuevo"],["nuevo",mz]];
const av=l=>l.reduce((a,b)=>a+b.length,0);
for(const s of seeds){const g=guion(s);for(const par of PARES){
  const pb=par.map(x=>x==="nuevo"?"base":x),ej={s,modo,par:par.join("/")};
  ERR.length=0;const H=await corre(pb,g),eh=ERR.splice(0).filter(e=>!/respuesta perdida|sin red/.test(e));const X=await corre(par,g),ex=ERR.splice(0).filter(e=>!/respuesta perdida|sin red/.test(e));
  suma("historias");if(ex.length>eh.length)suma("ERRORES de mas",1,{...ej,x:ex[0].slice(0,300)});
  if(X.notas!==H.notas)suma("NOTA distinta",1,{...ej,h:H.notas,x:X.notas});
  const dn=JSON.stringify(H.traza)!==JSON.stringify(X.traza);if(dn)suma("alguna cifra distinta por el camino");
  if(av(X.toasts)>av(H.toasts))suma("mas avisos",1,{...ej,h:H.toasts,x:X.toasts});if(av(X.toasts)<av(H.toasts))suma("menos avisos");
  const uni=new Set([...H.hechos,...X.hechos]),bien=BASEC+[...uni].reduce((n,k)=>n+4**k,0);
  // la otra meta, las reservas, las cuentas y los gastos de la nube, y los dos moviles, al final
  const fin=W=>{const [n,ms,ga]=JSON.parse(W.traza.at(-1));const sin=d=>[d[0].filter(x=>!x.startsWith("v:")),d[1].filter(x=>!x.startsWith("v:")),d[2],d[3],d[4]];return JSON.stringify([sin(n),ms.map(sin),ga]);};
  if(fin(H)!==fin(X))suma("CAMBIA otra cosa (reservas, otra meta, gastos)",1,{...ej,h:fin(H),x:fin(X)});
  if(H.ef===X.ef&&H.saved===X.saved){suma("igual");continue;}
  const e2={...ej,h:H.ef,x:X.ef,hs:H.saved,xs:X.saved,bien:bien/100,hechos:[...uni]};
  if(H.ef===null||X.ef===null){suma(X.ef===null?"PEOR desaparece":"vuelve la meta",1,e2);continue;}
  const a=dig(H.ef),b=dig(X.ef);if(!b||Object.keys(b).some(k=>b[k]>1&&!(a&&a[k]>1)||!uni.has(+k))){suma("PEOR dinero de mas",1,e2);continue;}
  const pierde=Object.keys(a||{}).filter(k=>!b[k]),gana=Object.keys(b).filter(k=>!(a&&a[k]));
  const dh=Math.abs(cents(H.ef)-bien),dx=Math.abs(cents(X.ef)-bien);
  if(H.saved!==null&&X.saved!==null&&Math.abs(cents(X.saved)-bien)>Math.abs(cents(H.saved)-bien))suma("lo que ve el viejo se aleja",1,e2);
  if(dx>dh)suma("PEOR",1,{...e2,pierde,gana});else if(pierde.length)suma("mejor en total, pero cambia unos por otros",1,{...e2,pierde,gana});else suma("mejor",1,e2);
}}
const ack=o=>{if(o&&typeof o==="object")for(const k in o){if(k==="red")o[k]=o[k].map(x=>x==="pierde"?"ok":x);else ack(o[k]);}return o;};
for(const e of EJ)if(/^PEOR|vuelve|unos por otros/.test(e.k)){const c=await corre(e.par.split("/").map(x=>x==="nuevo"?"base":x),ack(guion(e.s)));lg("CTRL",modo,e.s,"nuevo",e.x,"referencia con respuesta",c.ef,e.x===c.ef?"IGUAL":"DISTINTO");}
lg("TOT",modo,d0,c0,mz,JSON.stringify(T));for(const e of EJ)if(!/^mejor$|menos avisos/.test(e.k))lg("EJ",JSON.stringify(e).slice(0,900));
