// TEMPORAL. Tres moviles al dia, historias al azar: cada importe es 4^k centimos. node tres.mjs <raiz nuevo> <raiz base> <desde> <cuantas> [traza]
import path from "node:path"; import { pathToFileURL } from "node:url";
const st=globalThis.setTimeout; globalThis.setTimeout=(f,ms,...a)=>ms?st(f,ms,...a):setImmediate(f,...a);
const lg=console.log; console.log=(...a)=>String(a[0]).startsWith("toast:")||lg(...a);
const [nv,bs,d,n,tr]=process.argv.slice(2);
const fx=await import(pathToFileURL(path.join(nv,"tests/helpers/metas-moviles-fixture.mjs")));
const V={base:fx.leeFuentes(bs),nuevo:fx.leeFuentes(nv)};
const azar=s=>{let a=s>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};};
const B0=5000000, meta={id:"v",name:"Meta v",emoji:"x",target:9000000,saved:50000,deadline:null,monthly:null,color:"#5FD08A",createdAt:"2026-10-01T10:00:00.000Z",done:false,doneAt:null};
const semilla=()=>({_historyOwner:fx.DUENO,_savedAt:1000,accounts:[],debts:[],investments:[],fixed:[],assets:[],oneoffs:[],flows:[],budget:1000,goals:[{...meta}],settings:{reservaRules:[]},reservaLog:[],deleted:[],deletedAt:{}});
function guion(s){const r=azar(s),l=[];let k=0;for(let i=0;i<22;i++){const m=Math.floor(r()*3),x=r();
  if(x<.36&&k<9)l.push([m,r()<.75?"suma":"fija",k++]);else if(x<.58)l.push([m,"lee"]);else if(x<.8)l.push([m,"sube"]);else if(x<.95)l.push([m,"pierde"]);else l.push([m,"reinicia"]);}
  return l;}
async function corre(F,g){const sv=fx.nube(semilla(),[]),ms=[];for(let i=0;i<3;i++)ms.push(await fx.movil(sv,F,new Map(),0));await fx.asienta(sv,ms,9);
  const ve=m=>m.estado().goals.find(x=>x.id==="v");
  for(const [i,o,k] of g){const m=ms[i],im=4**(k||0)/100;
    if(o==="suma")m.suma("v",im);else if(o==="fija")m.edita("v",{saved:String(Math.round((ve(m).saved+im)*100)/100)});
    else if(o==="lee")await m.lee();else if(o==="sube"){await m.lee();await m.sube();}
    else if(o==="pierde"){await m.lee();m.red.pierde=true;await m.sube();m.red.pierde=false;}else ms[i]=await m.reinicia();
    if(tr){const e=x=>{const q=x.goals.find(y=>y.id==="v");return q.saved+" "+JSON.stringify(q.marca||0).replace(/"/g,"");};lg(i,o,k??"");lg("   N",e(sv.fila.data));ms.forEach((x,j)=>lg("   "+j,e(x.estado())));}
  }
  await fx.asienta(sv,ms,12);const f=ms.map(m=>ve(m)?.saved);if(new Set(f).size>1)throw new Error("distintos "+f);
  return{f:f[0],cop:ms.flatMap(m=>m.copias("v").flatMap(c=>(c.n||[]).map(x=>Math.round(x[1]*100)).concat(Math.round((c.total||0)*100)-B0)))};}
const dig=c=>{const q=[];for(let i=0;i<14;i++){q.push(Math.floor(c/4**i)%4);}return q;};
const T={},EJ=[];const su=(k,e)=>{T[k]=(T[k]||0)+1;if(e&&EJ.length<30&&k!=="mejor")EJ.push([k,e]);};
for(let s=+d;s<+d+ +n;s++){const g=guion(s),ks=g.filter(x=>x[2]!==undefined).map(x=>x[2]),bien=ks.reduce((a,k)=>a+4**k,0);su("historias");
  let h,x;try{h=await corre(V.base,g);}catch(e){su("falla base");continue;}
  try{x=await corre(V.nuevo,g);}catch(e){su("PEOR falla",{s,e:String(e).slice(0,200)});continue;}
  const ch=Math.round(h.f*100)-B0,cx=Math.round(x.f*100)-B0,e={s,h:ch,x:cx,bien};
  const dx=dig(cx),dh=dig(ch);if(cx<0||dx.some((v,i)=>v>1&&dh[i]<2||v&&!ks.includes(i)))su("PEOR dinero de mas",e);
  const cb=x.cop.filter(c=>c>0).map(dig);const sin=ks.filter(k=>!dx[k]&&!cb.some(q=>q[k])),sinH=ks.filter(k=>!dh[k]&&!h.cop.filter(c=>c>0).map(dig).some(q=>q[k]));
  if(sinH.length)su("base: pierde sin copia");if(sin.length)su(sin.some(k=>!sinH.includes(k))?"pierde sin copia y la base no":"pierde sin copia, como la base",{...e,sin});
  const a=Math.abs(ch-bien),b=Math.abs(cx-bien);su(b<a?"mejor":b>a?"PEOR lejos":"igual",b>a?e:0);}
const c0=v=>Math.round(v.f*100)-B0;for(const [k,e] of EJ)if(/^PEOR lejos/.test(k)){const q=c0(await corre(V.base,guion(e.s).map(p=>p[1]==="pierde"?[p[0],"sube"]:p)));lg("CTRL tres",e.s,"nuevo",e.x,"referencia con respuesta",q,q===e.x?"IGUAL":"DISTINTO");}
lg("TOT tres",d,n,JSON.stringify(T));EJ.forEach(e=>lg("EJ",JSON.stringify(e)));
