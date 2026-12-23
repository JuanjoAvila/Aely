// Azar por id, con llegadas: node lapidas-azar2.mjs <nueva> <publicada> <desde> <hasta> [solo].
// PIERDE = una compra viva en la nube y no borrada por él que la publicada enseña y la nueva no. Aquí la igual puede llegar
// después, irse, volver, traerla el propio móvil o un aviso. La lectura de la nube viene entera o falla (FIN-07); La app no pasa a la mezcla las filas de la nube con lápida (11-app-main.js, syncCloudExpenses); CRUDO=1 las pasa. VACIA=1 añade lecturas vacías (sin sesión).
// «borra desde cada móvil» = delExpense: una lápida (en las dos versiones la de la misma cuenta) y fuera la fila por id.
// RENOMBRA=1: además renombra en el otro móvil como `lapidasAlRenombrar` (pone la del nombre viejo, levanta la del nuevo).
// avisoFundido = un aviso sin cuenta, igual que un cargo del banco: la app los da por la misma compra; se cuenta aparte solo si se ven tantas filas como en la publicada.
import fs from "node:fs"; import {pathToFileURL} from "node:url";
const [,,N,P,DE,HA,SOLO]=process.argv;
const carga=async r=>{ const {loadPureLogic}=await import(pathToFileURL(r+"/scripts/load-pure-logic.mjs")); const l=f=>fs.readFileSync(r+"/"+f,"utf8").replaceAll("\r\n","\n"); return loadPureLogic(l("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(l("src/build-order.json")).map(f=>l("src/modules/"+f)).join("\n"))); };
const cs=[await carga(N),await carga(P)], HORA=Date.parse("2026-12-23T12:00:00Z"), cop=o=>JSON.parse(JSON.stringify(o));
const u=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0"), num=e=>+e.id.slice(-3);
const g={lecturas:0,PIERDE:0,avisoFundido:0,NOENTRA:0,revive:0,importadas:0,semillas:0,ganaId:0,doblesMenos:0,doblesMas:0,borradaMenos:0,borradaMas:0,inestable:0}, ej=[];
for(let s=+(SOLO||DE);s<=+(SOLO||HA);s++){
  let x=(s*2654435761+97)>>>0||1; const r=n=>{ x^=x<<13; x>>>=0; x^=x>>>17; x^=x<<5; x>>>=0; return x%n; };
  let id=0; const T=()=>["T1","T2","T3"][r(3)];
  const mk=()=>{ id++; const q=r(12), e={id:u(id),date:"2026-12-2"+(r(6)?1:2)+"T10:00:00.000Z",amount:r(9)?25:30,merchant:r(6)?"Tienda Ejemplo":"Mi compra",obName:"Tienda Ejemplo",category:"otros",source:"ob",status:"BOOK",ent:"trade_republic",obAcc:T(),extId:"r"+id};
    if(!r(4)) e.obOrd=2; if(q===0) delete e.obName; if(q===1) delete e.extId; if(q===2){ e.source="macrodroid"; delete e.obName; delete e.extId; delete e.obAcc; if(r(2)) delete e.ent; } if(q===3) e.ent="caixabank"; return e; };
  let nube=[...Array(1+r(3))].map(mk), tel=r(4)?[cop(nube),cop(nube)]:[[],[]], del=[[],[]], suyas=new Set(), hist=[], pierde=false; const pasos=[];
  // C3: a veces el móvil trae el estado hecho por la publicada.
  const estreno=r(3)?0:1+r(2);
  for(let p=0;p<3+r(5);p++){
    const q=r(10), i=nube.length?r(nube.length):-1;
    if(q<4&&i>=0){ nube[i]=Object.assign({},nube[i],nube[i].obAcc?{obAcc:T()}:{}); pasos.push("mueve "+num(nube[i])+">"+nube[i].obAcc); }
    else if(q===4||q===5){ const e=mk(); if(r(2)) nube.push(e); else nube.unshift(e);
      if(!r(3)&&e.source==="ob"&&e.ent==="trade_republic"&&e.obAcc){
        // La trae el banco al móvil, con el importador de verdad de cada versión: su fila, con su ordinal, es la que sube.
        nube=nube.filter(f=>f!==e); const tx=f=>({id:f.extId||"",date:f.date.slice(0,10),amount:f.amount,merchant:f.obName||"Tienda Ejemplo",ent:"trade_republic",acc:f.obAcc,status:"BOOK"});
        const txs=nube.filter(f=>f.source==="ob"&&f.obAcc&&!f.extId&&f.ent==="trade_republic").concat(e).map(tx);
        // Como 11-app-main.js: lo que trae el banco puede deshacer un cambio de cuenta, y se queda deshecho.
        tel=tel.map((t,k)=>{ const c=cs[k===0&&p<estreno?1:k]; return c.separaConElBanco?cop(c.separaConElBanco({expenses:t},cop(txs)).expenses):t; });
        const add=[0,1].map(k=>cs[k===0&&p<estreno?1:k].importObExpenses({accounts:[{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:1000}],expenses:cop(tel[k]),deleted:del[k],fixed:[],flows:[],debts:[],oneoffs:[],settings:{brokersOn:["trade_republic"]}},cop(txs))||[]).map(l=>l.filter(f=>!f.possibleDup));
        if(add[1].length>add[0].length){ g.NOENTRA++; if(ej.length<12&&!SOLO) ej.push({s,p,noentra:add.map(l=>l.length),pasos:cop(pasos)}); }
        const metes=add.map(l=>l.slice(0,1).map(f=>Object.assign(cop(f),{id:e.id}))), k=r(2), mete=metes[k].length?metes[k]:metes[1-k]; if(mete.length){ nube.push(cop(mete[0])); tel=tel.map((t,i)=>cop(metes[i]).concat(t)); g.importadas++; }
        pasos.push("la trae el banco: "+num(e)+"@"+e.obAcc+(mete.length?(mete[0].obOrd?"#"+mete[0].obOrd:""):" (ya estaba)")+(e.extId?"":" sin ref"));
      } else pasos.push("llega "+num(e)+"@"+(e.obAcc||"-")+(e.obOrd?"#2":"")+(e.source==="ob"?"":" aviso")+(e.ent==="caixabank"?" otro banco":"")+(e.extId?"":" sin ref")); }
    else if(q===6){ const f=mk(); f.source="ob"; f.ent="trade_republic"; f.obAcc=f.obAcc||T(); f.obName="Tienda Ejemplo"; const k=r(4)?cs[1].expenseDeletionKey(f):cs[1].keyOfExpense(f); del=del.map(d=>d.concat(k)); hist.push([[1,1],null]); pasos.push("lápida "+k); }
    else if(q===7&&i>=0){ const f=nube[i], modo=r(3); const ks=tel.map((t,k)=>{ const l=modo?[f]:t.filter(e=>e.id===f.id&&!cs[k].expenseIsTombstoned(e,cs[k].expenseDeletedSet({deleted:del[k],expenses:[]}))); const de=tel[0].find(e=>e.id===f.id); return (l.length?[l.find(e=>de&&e.obAcc===de.obAcc)||l.at(-1)]:[f]).map(e=>cs[k].expenseDeletionKey(e)); });
      del=del.map((d,k)=>d.concat(ks[k])); hist.push([ks.map(k=>k.length),f.id]); suyas.add(f.id); if(!modo) tel=tel.map(t=>t.filter(e=>e.id!==f.id)); if(r(3)) nube=nube.filter((_,j)=>j!==i); pasos.push("borra "+num(f)+"@"+f.obAcc+(modo?"":" desde cada móvil")); }
    else if(q===8&&hist.length){ const [n,de]=hist.pop(); del=del.map((d,k)=>d.slice(0,d.length-n[k])); if(de) suyas.delete(de); pasos.push("deshace"); }
    else if(q===9&&i>=0){ if(process.env.RENOMBRA&&nube[i].source==="ob"){ const m=nube[i].merchant==="Mi compra"?"Tienda Ejemplo":"Mi compra"; const alta=Object.assign({},nube[i],{merchant:m}); del=del.map((d,k)=>d.filter(x=>x!==cs[k].expenseRenameKey(alta)).concat(cs[k].expenseRenameKey(nube[i]))); hist.push([[1,1],null]); nube[i]=Object.assign({},nube[i],{merchant:m}); pasos.push("renombra en el otro móvil "+num(nube[i])+" "+m); } else nube[i]=Object.assign({},nube[i],r(2)?{merchant:r(2)?"Mi compra":"Tienda Ejemplo"}:{date:"2026-12-2"+(1+r(2))+"T10:00:00.000Z"}); if(!pasos.at(-1)?.startsWith("renombra")) pasos.push("cambia "+num(nube[i])+" "+nube[i].merchant+" "+nube[i].date.slice(8,10)); }
    const veces=1+r(3);
    for(let l=0;l<veces;l++){
      let trae=nube.slice(); if(process.env.VACIA&&!r(8)) trae=[]; if(!r(4)) trae.reverse();
      tel=tel.map((t,k)=>{ const c=cs[k===0&&p<estreno?1:k], ds=c.expenseDeletedSet({deleted:del[k],expenses:cop(t)}), w=c.keepCategoryChoices(t,cop(trae).filter(e=>process.env.CRUDO||!c.expenseIsTombstoned(e,ds)),HORA); return cop(c.mergeExpensesFromCloud(w.prev,w.incoming,HORA,ds,undefined,cop(trae)).list); });
      const ve=tel.map((t,k)=>{ const ds=cs[k].expenseDeletedSet({deleted:del[k],expenses:cop(t)}), m={}; t.forEach(e=>{ if(!cs[k].expenseIsTombstoned(e,ds)) m[e.id]=(m[e.id]||0)+1; }); return m; });
      const [n,b]=ve; g.lecturas++; const enNube=new Set(nube.map(e=>e.id));
      for(const i of new Set(Object.keys(n).concat(Object.keys(b)))){ const real=enNube.has(i)&&!suyas.has(i), a=n[i]||0,c=b[i]||0;
        if(real){ if(c&&!a&&nube.find(e=>e.id===i).source!=="ob"&&Object.values(n).reduce((x,y)=>x+y,0)>=Object.values(b).reduce((x,y)=>x+y,0)) g.avisoFundido++; else if(c&&!a){ g.PIERDE++; pierde=true; if(ej.length<12&&!SOLO&&ej.at(-1)?.s!==s) ej.push({s,p,id:+i.slice(-3),pasos:cop(pasos)}); } if(a&&!c) g.ganaId++; if(a<c&&a) g.doblesMenos++; if(a>c&&c){ g.doblesMas++; if(process.env.MAS&&ej.length<12&&!SOLO) ej.push({s,p,doble:+i.slice(-3),a,c,pasos:cop(pasos)}); } }
        else { if(a<c) g.borradaMenos++; if(a>c){ g.borradaMas++; if(!c) g.revive++; if(process.env.MAS&&ej.length<12&&!SOLO&&ej.at(-1)?.s!==s) ej.push({s,p,mas:+i.slice(-3),a,c,pasos:cop(pasos)}); } } }
      if(SOLO){ const pinta=k=>tel[k].map(e=>num(e)+"@"+(e.obAcc||"-")+(e.merchant[0]==="M"?"m":"")+(e.obOrd?"#"+e.obOrd:"")+(e.source==="ob"?"":"n")+(e.ent==="caixabank"?"c":"")+"/"+e.date.slice(9,10)+(e.amount===30?"$":"")+(e.obAccAntes?"<"+e.obAccAntes.map(a=>[].concat(a)[0]):"")+(cs[k].expenseIsTombstoned(e,cs[k].expenseDeletedSet({deleted:del[k],expenses:cop(tel[k])}))?"x":"")).join(" "); console.log(pasos.at(-1),"| trae",trae.map(e=>num(e)+"@"+e.obAcc+(e.obOrd?"#2":"")).join(" "),"\n   N",pinta(0),"\n   P",pinta(1)); }
    }
  }
  if(pierde) g.semillas++;
}
console.log(JSON.stringify(g)); ej.forEach(e=>console.log(JSON.stringify(e))); process.exitCode=g.PIERDE||g.NOENTRA?1:0;
