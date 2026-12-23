// azar1 clasificado compra a compra (lo pidió Chatin en su NO 6): node azar1-identidad.mjs <nueva> <publicada> [semillas] [solo]. Generador de lapidas-azar.mjs, sin tocar.
// Real = compras de la nube que él no ha borrado. Peor = la nueva se aleja de Real más que la publicada.
// Azar con lápidas: node lapidas-azar.mjs <nueva> <publicada> [semillas].
import fs from "node:fs"; import {pathToFileURL} from "node:url";
const [,,N,P,S="40000"]=process.argv, solo=+process.argv[5]||0;
const carga=async r=>{ const {loadPureLogic}=await import(pathToFileURL(r+"/scripts/load-pure-logic.mjs")); const l=(f)=>fs.readFileSync(r+"/"+f,"utf8").replaceAll("\r\n","\n"); return loadPureLogic(l("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(l("src/build-order.json")).map(f=>l("src/modules/"+f)).join("\n"))); };
const cs=[await carga(N),await carga(P)], HORA=Date.parse("2026-12-23T12:00:00Z");
const u=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const id_={lecturas:0,malas:{},PEOR:{},nuevaDobla:0,motivo:{},pubDobla:0}, rast=[], sin=[];
let peor=0,igual=0,mejor=0,parpadeo=0; const ej=[], tipos={}, sinel={};
const pinta=(k,t,del)=>t.map(e=>e.id.slice(-1)+"@"+e.obAcc+(e.merchant[0]==="M"?"m":"")+(e.obOrd?"#2":"")+(e.obAccAntes?"<"+e.obAccAntes.map(a=>[].concat(a)[0]):"")+(cs[k].expenseIsTombstoned(e,cs[k].expenseDeletedSet({deleted:del,expenses:[]}))?"x":"")).join(" ");
for(let s=solo||1;s<=(solo||+S);s++){
  let x=s*2654435761>>>0; const r=n=>{ x^=x<<13; x>>>=0; x^=x>>>17; x^=x<<5; x>>>=0; return x%n; };
  const cop=o=>JSON.parse(JSON.stringify(o));
  const mk=(id,acc,o)=>Object.assign({id:u(id),date:"2026-12-2"+(1+(o.d||0))+"T10:00:00.000Z",amount:25,merchant:o.m||"Tienda Ejemplo",obName:"Tienda Ejemplo",category:"otros",source:"ob",status:"BOOK",ent:"trade_republic",obAcc:acc,extId:"r"+id},o.ord?{obOrd:o.ord}:{});
  const ids=1+r(3), T=()=>["T1","T2","T3"][r(3)], op=[...Array(ids)].map(()=>({ord:r(4)?0:2,m:r(6)?"":"Mi compra",d:r(5)?0:1}));
  let nube=op.map((o,i)=>mk(i+1,T(),o)); let tel=[cop(nube),cop(nube)]; if(!r(4)) tel=[[],[]];
  let del=[], suyas=[], ult=[]; const pasos=[];
  for(let p=0;p<2+r(4);p++){
    const q=r(6);
    if(q<3&&nube.length){ const i=r(nube.length); nube[i]=Object.assign({},nube[i],{obAcc:T()}); pasos.push("mueve "+nube[i].id.slice(-1)+"→"+nube[i].obAcc); }
    else if(q===3){ const f=mk(8,T(),{ord:r(4)?0:2}); del=del.concat(r(6)?[cs[1].expenseDeletionKey(f)]:[cs[1].keyOfExpense(f)]); ult.push(0); pasos.push("lápida "+del.at(-1)); }
    else if(q===4&&nube.length){ const i=r(nube.length),f=nube[i]; del=del.concat(cs[1].expenseDeletionKey(f)); suyas.push(f.id); ult.push(1); if(r(3)) nube=nube.filter((_,j)=>j!==i); pasos.push("borra "+f.id.slice(-1)+"@"+f.obAcc); }
    else if(q===5&&del.length){ { const k=del.at(-1); del=del.slice(0,-1); if(ult.pop()) suyas.pop(); } pasos.push("deshace"); }
    const lecturas=1+r(2);
    for(let l=0;l<lecturas;l++) tel=tel.map((t,k)=>{ const c=cs[k], ds=c.expenseDeletedSet({deleted:del,expenses:cop(t)}), w=c.keepCategoryChoices(t,cop(nube),HORA); return c.mergeExpensesFromCloud(w.prev,w.incoming,HORA,ds).list; });
    const v=tel.map((t,k)=>{ const ds=cs[k].expenseDeletedSet({deleted:del,expenses:cop(t)}), m={}; t.filter(e=>!cs[k].expenseIsTombstoned(e,ds)).forEach(e=>{ m[e.id.slice(-1)]=(m[e.id.slice(-1)]||0)+1; }); return m; });
    const [n,b]=v, fal=Object.keys(b).filter(i=>!n[i]), mas=Object.keys(n).filter(i=>n[i]>(b[i]||0));
    const sn=Object.values(n).reduce((a,z)=>a+z,0), sb=Object.values(b).reduce((a,z)=>a+z,0);
    if(solo) console.log(pasos.at(-1),"| nube",nube.map(e=>e.id.slice(-1)+"@"+e.obAcc+(e.merchant[0]==="M"?"m":"")+(e.obOrd?"#2":"")).join(" "),"| nueva",pinta(0,tel[0],del),"| 337",pinta(1,tel[1],del));
    const real=nube.filter(e=>!suyas.includes(e.id)).length, vieja=del.some(k=>/^\d/.test(k))?" (lápida antigua)":"", dn=Math.abs(sn-real), db=Math.abs(sb-real);
    const cf=cs[1], df=cf.expenseDeletedSet({deleted:del,expenses:[]}), frio=cf.mergeExpensesFromCloud([],cop(nube),HORA,df).list.filter(e=>!cf.expenseIsTombstoned(e,df)).length;
    { // por identidad: cada compra contra lo que hay de verdad, contada una vez
      const vivos=new Set(nube.filter(e=>!suyas.includes(e.id)).map(e=>e.id.slice(-1))), ids=new Set([...vivos,...Object.keys(n),...Object.keys(b)]);
      const R=i=>vivos.has(i)?1:0, err=(m,i)=>Math.abs((m[i]||0)-R(i)), malas=[...ids].filter(i=>err(n,i)>err(b,i));
      id_.lecturas++; malas.forEach(i=>{ const c=(n[i]||0)<R(i)?((b[i]||0)?"PIERDE":"falta, y en la 337 también"):R(i)?"DOBLA":"enseña borrada"; id_.malas[c]=(id_.malas[c]||0)+1; if(rast.length<40) rast.push({s,c,i,pasos:cop(pasos),nube:pinta(0,nube,[]),nueva:pinta(0,tel[0],del),pub:pinta(1,tel[1],del)}); });
      if(Object.keys(n).some(i=>R(i)&&n[i]>1)) id_.nuevaDobla++;
      // Por qué sigue doble: otra compra distinta igual que ella (importe, día y nombre), una lápida que taparía su sitio, o nada.
      Object.keys(n).filter(i=>R(i)&&n[i]>1).forEach(i=>{ const suyasF=tel[0].concat(nube).filter(e=>e.id.slice(-1)===i), k=new Set(suyasF.flatMap(e=>cs[0].clavesDeIgual(e)));
        const otra=tel[0].concat(nube).some(e=>e.id.slice(-1)!==i&&cs[0].clavesDeIgual(e).some(x=>k.has(x))), ds=cs[0].expenseDeletedSet({deleted:del,expenses:[]}), tapa=suyasF.some(e=>cs[0].expenseIsTombstoned(e,ds));
        const c=otra?"hay otra igual":tapa?"una lápida tapa uno de sus sitios":"SIN MOTIVO"; id_.motivo[c]=(id_.motivo[c]||0)+1; if(!otra&&(id_.ej=id_.ej||[]).length<6) id_.ej.push({s,c,i,nueva:pinta(0,tel[0],del),nube:pinta(0,nube,[]),pasos:cop(pasos)}); }); if(Object.keys(b).some(i=>R(i)&&b[i]>1)) id_.pubDobla++;
      if(dn>db){ const dob=Object.keys(b).some(i=>b[i]>1), k=malas.length?"PEOR DE VERDAD":dob?"la 337 dobla una y eso tapa otro hueco":"la 337 enseña una borrada y eso tapa otro hueco"; id_.PEOR[k]=(id_.PEOR[k]||0)+1; if(!dob||malas.length) sin.push({s,k,real,pasos:cop(pasos),nube:pinta(0,nube,[]),nueva:pinta(0,tel[0],del),pub:pinta(1,tel[1],del),porCompra:[...ids].sort().map(i=>i+": real "+R(i)+", nueva "+(n[i]||0)+", 337 "+(b[i]||0)).join("; ")}); }
    }
    const pierde=nube.filter(e=>!suyas.includes(e.id)&&b[e.id.slice(-1)]&&!n[e.id.slice(-1)]).length; if(pierde&&dn<=db) sinel[vieja]=(sinel[vieja]||0)+1;
    if(pierde&&dn>db) tipos["PIERDE UNA QUE CONTABA"+vieja]=(tipos["PIERDE UNA QUE CONTABA"+vieja]||0)+1;
    if(dn>db){ peor++; const t=(sn===frio?"[como la 337 en frío] ":"")+(pierde?"PIERDE ":"")+(sn<real?"falta":"sobra")+vieja; tipos[t]=(tipos[t]||0)+1; if((ej[t]=ej[t]||[]).length<5) ej[t].push({s,op:op.map(o=>[o.m||"T",o.ord,o.d].join()),pasos:cop(pasos),real,n:tel[0].map(e=>e.id.slice(-1)+"@"+e.obAcc+(e.merchant[0]==="M"?"m":"")+(e.obOrd?"#2":"")+(e.obAccAntes?"<"+e.obAccAntes.map(a=>[].concat(a)[0]):"")+(cs[0].expenseIsTombstoned(e,cs[0].expenseDeletedSet({deleted:del,expenses:[]}))?"x":"")),b:tel[1].map(e=>e.id.slice(-1)+"@"+e.obAcc+(e.merchant[0]==="M"?"m":"")+(e.obOrd?"#2":"")+(e.obAccAntes?"<"+e.obAccAntes.map(a=>[].concat(a)[0]):"")+(cs[1].expenseIsTombstoned(e,cs[1].expenseDeletedSet({deleted:del,expenses:[]}))?"x":""))}); }
    else if(dn===db) igual++; else mejor++;
  }
}
console.log("PEOR por total",peor,"IGUAL",igual,"MEJOR",mejor); const ejs=id_.ej||[]; delete id_.ej; console.log("POR IDENTIDAD",JSON.stringify(id_)); ejs.forEach(e=>console.log("DOBLE SIN OTRA IGUAL",JSON.stringify(e))); rast.forEach(e=>console.log("MALA",JSON.stringify(e))); console.log("SIN DOBLE EN LA 337:",sin.length); sin.forEach(e=>console.log(JSON.stringify(e))); process.exitCode=Object.keys(id_.malas).some(k=>k!=="falta, y en la 337 también")||id_.PEOR["PEOR DE VERDAD"]||id_.motivo["SIN MOTIVO"]?1:0;
