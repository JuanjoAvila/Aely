// Historias al azar con dos moviles. La MISMA semilla se repite con cada pareja de versiones y se compara aporte por aporte.
// node metas-azar.mjs <desde> <cuantas> <330|14> [todo|sinfijar]   Cada aporte vale 4^i centimos: el saldo dice cuales estan y si alguno entro dos veces.
import {fx,V,azar} from "./base.mjs";
const {DUENO,asienta,movil,nube,uuid}=fx,[desde,cuantas]=[process.argv[2].includes(',')||process.argv[3]==='lista'?process.argv[2].split(',').map(Number):+process.argv[2],+process.argv[3]],VJ="base",FIJAR=process.argv[5]==="todo";
const meta=(id,saved)=>({id,name:"Meta "+id,emoji:"🎯",target:9e6,saved,deadline:null,monthly:null,color:"#5FD08A",createdAt:"2026-10-01T10:00:00.000Z",done:false,doneAt:null});
const G=[1,2,3].map(i=>({id:uuid(i),user_id:DUENO,fecha:"2026-10-2"+i+"T10:00:00.000Z",importe:40+i,comercio:"Comercio inventado "+i,cat:"otros",source:"ob:sabadell#refref-"+i,no_card:false,nota:null,nota_edit:false}));
const BASE=50000;
const semilla=()=>({_historyOwner:DUENO,_savedAt:1000,accounts:[],debts:[],investments:[],fixed:[],assets:[],oneoffs:[],flows:[],budget:1000,goals:[meta("v",BASE),meta("o",120)],settings:{reservaRules:[{id:"r-x",goalId:"v",kind:"fixed",value:50,name:"Reserva"}]},deleted:[],deletedAt:{},reservaLog:[{id:"e0",ruleId:"r-x",goalId:"v",name:"Reserva",amount:50,aportado:50,date:"2026-11-01T10:00:00.000Z",incomeKey:"e0"}]});
const cam=(m,p)=>m.set(s=>Object.assign({},s,{goals:s.goals.map(g=>g.id==="v"?Object.assign({},g,p):g)}));
// el guion sale de la semilla, no de lo que pase en cada version
function guion(s){const r=azar(s),de=l=>l[Math.floor(r()*l.length)],pasos=[];let n=0,serie=0;
  const desf=[de([0,0,0,-3e5,3e5]),de([0,0,0,-3e5,3e5])];
  const nR=1+Math.floor(r()*3);
  for(let k=0;k<nR;k++){const act=[0,1].map(()=>{const l=[];for(let j=Math.floor(r()*3);j-->0&&n<9;){const o=de(process.argv[5]==="dinero"?["mas","asi","gasto","otra"]:process.argv[5]==="nombre"?["mas","asi","mas","asi","gasto","nom"]:process.argv[5]==="grok"?["mas","mas","asi","obj","nom","quita","gasto","otra","fijalee","fijalee","regla","regla"]:process.argv[5]==="borrar"?["mas","asi","mas","asi","gasto","quita"]:FIJAR?["mas","mas","asi","asi","obj","nom","quita","gasto","otra","fija"]:["mas","mas","mas","asi","asi","asi","obj","nom","quita","gasto","otra"]);l.push(o==="mas"||o==="asi"||o==="fija"||o==="fijalee"?[o,n++]:[o,++serie]);}return l;});
    pasos.push({act,primero:de([0,1]),red:[de(["ok","ok","ok","pierde","corta"]),de(["ok","ok","ok","pierde","corta"])],sync:[r()<.75,r()<.75],ciegas:r()<.4,rei:[r()<.15,r()<.15]});}
  return{desf,pasos,ultimo:de([0,1])};}
const TR=process.argv.includes("traza");const fo=(sv,ms)=>JSON.stringify([ms.map(m=>{const g=m.estado().goals.find(x=>x.id==="v");return g?g.saved:(m.estado().metasQuitadas||[]).some(x=>x.id==="v")?"Q":null;}),"nube",(sv.fila.data.goals.find(x=>x.id==="v")||{}).saved,(sv.fila.data.metasQuitadas||[]).map(x=>x.id+x.saved).join(),"log",sv.fila.data.reservaLog.map(l=>l.goalId+l.amount).join(),"gasto",sv.gastos.map(x=>x.meta_id||x.goal_id||0).join("")]);
const imp=i=>4**i/100;const saca2=v=>{const q={};let c=Math.round((v-BASE)*100);if(c>0)for(let i=0;c;i++,c=Math.floor(c/4))if(c%4)q[i]=c%4;return q;};
async function corre(par,g){
  const sv=nube(semilla(),G),ms=[];for(const i of[0,1])ms.push(await movil(sv,V[par[i]],new Map(),g.desf[i]));
  const hechos=new Set(),apG=new Set();let notas=[];
  for(const p of g.pasos){
    if(TR)console.log(par.join('/'),JSON.stringify(p));
    for(const i of[p.primero,1-p.primero])for(const [o,k] of p.act[i]){const m=ms[i],hay=m.estado().goals.some(x=>x.id==="v");
      if(o==="otra"){m.reparte("o",50,"o"+k);continue;}
      if(o==="regla"){m.set(s=>Object.assign({},s,{settings:Object.assign({},s.settings,{reservaRules:s.settings.reservaRules.map(x=>x.id==="r-x"?Object.assign({},x,{value:50+k}):x)})}));continue;}
      if(o==="fijalee")await m.lee();
      if(!m.estado().goals.some(x=>x.id==="v"))continue;
      if(o==="mas"){m.suma("v",imp(k));hechos.add(k);}else if(o==="asi"){m.reparte("v",imp(k),"k"+k);hechos.add(k);}
      else if(o==="obj")cam(m,{target:8e6+k});else if(o==="nom")cam(m,{name:"Nombre "+k});else if(o==="quita")m.borraEnPlan("v");
      else if(o==="fija"||o==="fijalee")m.edita("v",{saved:String(m.estado().goals.find(x=>x.id==="v").saved+imp(k))}),hechos.add(k);
      else if(o==="gasto"){const e=m.estado().expenses.find(e=>e.id===uuid(1+k%3)&&!e.goalId);if(e){try{m.aporta(e.id,"v");apG.add(e.id);}catch(x){}}}}
    if(TR)console.log("   tras actos",fo(sv,ms),ms.map(m=>m.subir));for(const i of[0,1])if(p.rei[i])ms[i]=await ms[i].reinicia();
    for(const i of[p.primero,1-p.primero])if(p.sync[i]){const m=ms[i];m.red.corta=p.red[i]==="corta";m.red.pierde=p.red[i]==="pierde";
      if(!p.ciegas)await m.lee();await m.subeMarcas();await m.sube();m.red.corta=m.red.pierde=false;if(TR)console.log('   tras sync',i?'B':'A',fo(sv,ms));}
  }
  if(TR)console.log("  antes de asentar",fo(sv,ms),ms.map(m=>m.subir));
  const dd=()=>{if(TR)for(const m of ms){const e=m.estado(),b=(e._goalSync&&e._goalSync.base||[]).find(x=>x.id==="v"),l=e.goals.find(x=>x.id==="v");if(b&&l)console.log("      dif",ms.indexOf(m)?"B":"A",[...new Set([...Object.keys(b),...Object.keys(l)])].filter(k=>JSON.stringify(b[k])!==JSON.stringify(l[k])).map(k=>k+":"+JSON.stringify(b[k])+">"+JSON.stringify(l[k])).join(" "));else console.log("      dif",ms.indexOf(m)?"B":"A",b?"base":"-",l?"local":"-",e._goalSync&&Object.keys(e._goalSync.unidas||{}).join());}};
  if(TR)console.log(par.join('/')+"  dif");dd();
  const os=g.ultimo?[ms[1],ms[0]]:ms;for(const m of os)m.subir=m.subir||false;
  if(TR)for(let v=0;v<3;v++)for(const m of os){await m.lee();await m.subeMarcas();await m.sube();console.log('   asienta',ms.indexOf(m)?'B':'A',fo(sv,ms));dd();}
  try{await asienta(sv,os,10);}catch(e){notas.push("NO-PARA");}
  const w=sv.fila.data.goals.find(x=>x.id==="v");
  const lee=ms.find(m=>m.c.goalNubeMeta),ent=lee?(lee.c.goalNubeLee(JSON.parse(JSON.stringify(sv.fila.data))).data):sv.fila.data,wE=ent.goals.find(x=>x.id==="v"),ef=wE?wE.saved:null,reg=d=>((d.settings.reservaRules||[]).find(x=>x.id==="r-x")||{}).value;
  if(ms.some(m=>reg(m.estado())!==reg(m.c.goalNubeMeta?ent:sv.fila.data)))notas.push("REGLA-DISTINTA");
  if(ms.some(m=>{const x=m.estado().goals.find(x=>x.id==="v");return(x?x.saved:null)!==(m.c.goalNubeMeta?ef:w?w.saved:null);}))notas.push("DISTINTOS");
  // Dos cuentas: lo que hay en la nube tal cual (lo que ve un movil viejo) y lo que ve uno nuevo. Un aporte tiene que estar en LAS DOS para no contar como peor.
  let raro=false;const saca=v=>{const q={};if(v!=null){let c=Math.round((v-BASE)*100);if(c<0)raro=true;else for(let i=0;c;i++,c=Math.floor(c/4))if(c%4)q[i]=c%4;}return q;};
  const cuenta=saca(w?w.saved:null),cuentaEf=saca(ef);
  const gastosSin=w?0:ms[0].estado().expenses.filter(e=>e.goalId==="v").length;
  return{estados:ms.flatMap(m=>((m.estado()._goalSync||{}).conflicts||[]).map(c=>Array.isArray(c.local)?{goals:c.local}:c.local)),copias:ms.flatMap(m=>m.c.goalAvisosLee?m.copias('v'):[]),saved:w?w.saved:null,ef,hechos,cuenta,cuentaEf,raro,notas:notas.join("+"),gastosSin,avisos:ms.map(m=>m.avisos.length+(m.c.goalAvisosLee?" copias "+JSON.stringify(m.copias("v").map(c=>[c.total,c.queda,c.n&&c.n.map(x=>x[1])])):""))};
}
V.base=fx.leeFuentes("commit:a6e9222d1af11f9c18bba535aa32bd74631e618a"); // dos moviles nuevos: los de antes del arreglo contra los de ahora
const MEZ=process.argv[4]==="mez";const T={};const suma=(k,c,n=1)=>{const z=T[k]=T[k]||{};z[c]=(z[c]||0)+n;};
const peores=[],totales=[];
for(const s of Array.isArray(desde)?desde:Array.from({length:cuantas},(_,i)=>desde+i)){const g=guion(s),H=await corre([VJ,VJ],g);
  const N={};
  for(const par of MEZ?[["base","BETA"],["BETA","base"]]:[["BETA","BETA"]]){const k=MEZ?par.join("/").replace("base","377").replace("BETA","nuevo"):"nuevos",X=await corre(par,g);H.cuenta=H.cuentaEf;H.saved=H.ef;if(!MEZ){X.cuenta=X.cuentaEf;X.saved=X.ef;}
    // Mezcla con la 377: «de verdad» = no está ni para el nuevo; «solo no lo ve» = está aparte y la 377 no lo entiende.
    if(MEZ){const f=Object.keys(H.cuenta).filter(i=>H.cuenta[i]>0),noEf=f.filter(i=>!(X.cuentaEf[i]>0)),noCr=f.filter(i=>!(X.cuenta[i]>0)&&X.cuentaEf[i]>0);
      if(noEf.length){suma(k,"PERDIDO DE VERDAD");peores.push({tipo:"PERDIDO",s,k,noEf,vieja:H.saved,mezcla:X.saved,ef:X.ef,avisos:X.avisos});}if(noCr.length)suma(k,"solo no lo ve la 377");
      if(H.saved!==null&&(X.ef===null||X.ef<H.saved-.004)){suma(k,"TOTAL-MENOR en el nuevo");}
      if(X.saved!==X.ef)suma(k,"377 y nuevo ven cifras distintas");}
    if(H.saved===null&&X.saved!==null){suma(k,"VUELVE");peores.push({tipo:"VUELVE",s,k,mezcla:X.ef,avisos:X.avisos});}if(X.saved!==H.saved)suma(k,"cifra distinta");const av=l=>l.map(x=>parseInt(x)).reduce((a,b)=>a+b,0);if(av(X.avisos)>av(H.avisos))suma(k,"mas avisos");if(av(X.avisos)<av(H.avisos))suma(k,"menos avisos");suma(k,"semillas");
    const univ=new Set([...H.hechos,...X.hechos]);
    const pierde=[...univ].filter(i=>(H.cuenta[i]||0)>0&&!(X.cuenta[i]>0&&X.cuentaEf[i]>0)),gana=[...univ].filter(i=>!(H.cuenta[i]>0)&&X.cuentaEf[i]>0);
    // Falta y no esta en ninguna copia de los dos moviles (ni en su total ni entre sus aportes).
    const enCopia=i=>X.copias.some(c=>(c.n||[]).some(x=>Math.abs(x[1]-imp(+i))<.004)||(saca2(c.total)[i]||0)>0),falta2=pierde.filter(i=>!(X.cuentaEf[i]>0)&&!enCopia(i));
    const enEstado=(W,i)=>W.estados.some(e=>(saca2((((e&&e.goals)||[]).concat((e&&e.metasQuitadas)||[]).find(x=>x&&x.id==="v")||{}).saved)[i]||0)>0),avisado=W=>W.avisos.some(x=>parseInt(x)>0);
    // Lo que se pierde en cada mundo, comparado: sin copia que se vea, y sin copia, sin estado guardado y sin aviso.
    for(const [w,W] of [["377-377",H],["aqui",X]]){if(W.ef===null)continue;const c=i=>W.copias.some(c=>(c.n||[]).some(x=>Math.abs(x[1]-imp(+i))<.004)||(saca2(c.total)[i]||0)>0),p=[...W.hechos].filter(i=>!(W.cuentaEf[i]>0)&&!c(i));
      if(p.length)suma(k,w+" pierde algo sin copia visible");const z=p.filter(i=>!enEstado(W,i));if(z.length)suma(k,w+" ni copia visible ni estado guardado");if(z.length&&!avisado(W))suma(k,w+" NI COPIA NI AVISO");if(z.length&&!avisado(W)&&w==="aqui"&&z.some(i=>H.cuentaEf[i]>0))peores.push({tipo:"NI COPIA NI AVISO",s,k,z,vieja:H.saved,ef:X.ef,avisos:X.avisos});}
    if(falta2.length){suma(k,"SIN COPIA");peores.push({tipo:"SIN COPIA",s,k,falta2,vieja:H.saved,ef:X.ef,avisos:X.avisos});}
    const doble=[...univ].filter(i=>Math.max(X.cuenta[i]||0,X.cuentaEf[i]||0)>1&&(H.cuenta[i]||0)<=1), fuera=Object.keys(Object.assign({},X.cuenta,X.cuentaEf)).filter(i=>!univ.has(+i));
    // Total por debajo de dos viejos, lleve la etiqueta que lleve: la cifra que ve el viejo y la que ve el nuevo.
    if(H.saved!==null&&(X.saved===null||X.saved<H.saved-.004||X.ef<H.saved-.004)){suma(k,"TOTAL-MENOR");totales.push({s,k,vieja:H.saved,mezcla:X.saved,ef:X.ef,pierde,gana,fija:g.pasos.some(p=>p.act.some(l=>l.some(a=>a[0]==="fija"))),avisos:X.avisos});}
    const desap=X.saved===null&&H.saved!==null;
    if(pierde.length){suma(k,gana.length?"cambia unos por otros":"FALTA-MAS");peores.push({tipo:gana.length?"cambia":"FALTA-MAS",s,k,pierde,gana,desap,vieja:H.saved,mezcla:X.saved,ef:X.ef,nuevas:N.saved});}
    else suma(k,gana.length?"mejor":"igual");
    if(desap&&!pierde.length){suma(k,"DESAPARECE");peores.push({tipo:"DESAPARECE",s,k,vieja:H.saved,mezcla:X.saved,ef:X.ef,nuevas:N.saved});}
    if(doble.length||fuera.length||X.raro&&!H.raro){suma(k,"DOBLE");peores.push({tipo:"DOBLE",s,k,doble,fuera,vieja:H.saved,mezcla:X.saved,ef:X.ef,nuevas:N.saved});}
    if(X.notas&&!H.notas){suma(k,"NOTA "+X.notas);peores.push({tipo:X.notas,s,k});}
    if(X.gastosSin>H.gastosSin){suma(k,"APORTE-SIN-META");peores.push({tipo:"SINMETA",s,k});}
    if(H.notas)suma(k,"vieja con nota "+H.notas);
  }}
console.log(JSON.stringify(T));for(const p of peores)console.log(JSON.stringify(p));for(const p of totales)console.log(JSON.stringify(Object.assign({tipo:"TOTAL-MENOR"},p)));
