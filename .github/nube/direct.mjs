// EL BANCO CORRIGE LA CUENTA DE UN MOVIMIENTO Y NO SE CUENTA DOS VECES (23/12/2026).
// La clave de un gasto lleva su cuenta: si la nube traía la misma fila (mismo id) en otra cuenta, el móvil se
// quedaba con las dos. Aquí se fija que mismo id = misma fila y manda la cuenta de la nube, que ids distintos no
// se unen por esto, y que sin prueba no se quita nada. Corre sobre src/modules. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { pathToFileURL } from "node:url";
const R=process.argv[2]; const { loadPureLogic }=await import(pathToFileURL(R+"/scripts/load-pure-logic.mjs").href);

const source=file=>fs.readFileSync(R+"/"+file,"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json")), shell=source("src/shell.html"), CORE="00-core.js";
const cargar=cambiar=>loadPureLogic(shell.replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>{
  const s=source("src/modules/"+f); return cambiar&&f===CORE?cambiar(s):s; }).join("\n")));
const copia=x=>JSON.parse(JSON.stringify(x));
const uuid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const HORA=Date.parse("2026-12-22T18:00:00Z");
const fila=(n,acc,extra)=>Object.assign({id:uuid(n),ent:"trade_republic",date:"2026-12-22T12:00:00.000Z",amount:25,merchant:"Tienda Ejemplo",obName:"Tienda Ejemplo",category:"otros",source:"ob",status:"BOOK",obAcc:acc,extId:"r"+n},extra||{});
const con=(f,x)=>{ const y=Object.assign({},f,x); for(const k in y) if(y[k]===undefined) delete y[k]; return y; };

const c=cargar(), A=fila(1,'A1',{note:'Nota Alfa',noteEdited:true,noteEditAt:40}), B=con(A,{ent:'caixabank',obAcc:'B1',merchant:'Comercio Beta',obName:'Comercio Beta',category:'ocio',note:'Nota Beta',noteEditAt:90}), N=con(A,{obAcc:'A2'});
const show=l=>l.map(e=>({ent:e.ent,acc:e.obAcc,ref:e.extId,cat:e.category,note:e.note,merchant:e.merchant,amount:e.amount,ownTransferRejected:e.ownTransferRejected}));const leer=(p,n)=>{const k=c.keepCategoryChoices(copia(p),copia(n),HORA),r=c.mergeExpensesFromCloud(k.prev,k.incoming,HORA,{});return {p:show(k.prev),r:r.list};};
for(const p of [[A,B],[B,A]])for(const newAcc of ['A2','B1']){const n=[{...N,obAcc:newAcc}], r=leer(p,n);console.log(JSON.stringify({kind:'two banks',p:show(p),inter:r.p,out:show(r.r),again:show(leer(r.r,n).r)}));}
const old={...A,ownTransferRejected:true,note:'mía',noteEditAt:100},good={...N,note:'nueva',noteEditAt:110};for(const p of [[old,good],[good,old]]){const r=leer(p,[good]);console.log(JSON.stringify({kind:'veto',p:show(p),inter:r.p,out:show(r.r)}));}
// Añadido (i110): el fallo es que una fila con el nombre o la categoría de un banco aparezca en la cuenta del otro.
let mal=0; for(const p of [[A,B],[B,A]]) for(const newAcc of ["A2","B1"]){ let r=leer(p,[{...N,obAcc:newAcc}]).r; for(let i=0;i<3;i++){
  const cb=r.filter(e=>e.ent==="caixabank"), tr=r.filter(e=>e.ent==="trade_republic"), b=cb.length===1&&cb[0].obAcc==="B1"&&cb[0].merchant==="Comercio Beta"&&cb[0].category==="ocio"&&cb[0].note==="Nota Beta", a=tr.length===1&&tr[0].obAcc===newAcc&&tr[0].merchant==="Tienda Ejemplo"&&tr[0].category==="otros"&&tr[0].note==="Nota Alfa";
  if(!a||!b){ mal++; console.log("MAL",p[0].ent,newAcc,"lectura",i+1,"filas",r.length,"suma",r.reduce((s,e)=>s+e.amount,0),b?"":"[CaixaBank tocado]",a?"":"[TR no queda en una]"); } r=leer(r,[{...N,obAcc:newAcc}]).r; } }
console.log("cruces de banco MAL",mal,"de 12"); process.exitCode=mal?1:0;
