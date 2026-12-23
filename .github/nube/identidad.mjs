// Dos compras iguales (mismo sitio e importe) y UNA corregida en un móvil mientras en otro se elige la de dentro. uso: identidad.mjs <337> <rama> [salto: solo uno de cada tantos]
// Cada historia corre entera con la 337 y con la rama: la decisión va a SU compra o se queda como en la 337; ninguna otra compra cambia.
import {arbol,movil,nubeDe,empieza,uuid,J,R,vacio} from "./lib.mjs"; const [,,p7,pr,salto="1"]=process.argv, tres=async r=>[await arbol(r),await arbol(r),await arbol(r)], V=await tres(p7),N=await tres(pr);
let n=0,mal=0; const cta={}; const ok=(g,b,t)=>{ n++; const c=cta[g]=cta[g]||[0,0]; c[1]++; if(!b){mal++;c[0]++; if(c[0]<=3)console.log("MAL",g,JSON.stringify(t));} };
const M="Farmacia Ejemplo", gira=nu=>{ if(nu.blob&&nu.blob.subcats)nu.blob.subcats=Object.fromEntries(Object.entries(nu.blob.subcats).reverse()); if(nu.blob&&nu.blob.subMov)nu.blob.subMov=Object.fromEntries(Object.entries(nu.blob.subMov).reverse()); };
// B: la otra compra igual. cuándo nace, y en qué se parece
const B={"otro día":{date:"2026-12-21T12:00:00Z",extId:"B1"},"otro día, antes":{date:"2026-12-02T12:00:00Z",extId:"B1"},"mismo día que la vieja, otro banco":{ent:"revolut",obAcc:"R",extId:"B1"},"mismo día que la nueva, otro banco":{date:"2026-12-22T12:00:00Z",ent:"revolut",obAcc:"R",extId:"B1"},"misma referencia en otro banco":{date:"2026-12-21T12:00:00Z",ent:"revolut",obAcc:"R"},"otro importe":{amount:25,extId:"B1"},"a mano":{date:"2026-12-21T12:00:00Z",source:"manual",extId:undefined,ent:undefined,obAcc:undefined}};
const ED={fecha:{date:"2026-12-22T12:00:00Z"},importe:{amount:25},nombre:{merchant:M+" Dos"}};
const HACE=["corrige","corrige dos veces","corrige y vuelve","retira y da de alta otra","corrige, retira y da de alta otra"];
const mundo=(cs,o)=>{ empieza(); const a={id:uuid(),date:"2026-12-20T12:00:00Z",amount:20,merchant:M,obName:M,source:"ob",ent:"sabadell",obAcc:"A",extId:"A1",category:"salud",status:"BOOK"}, b={...a,id:uuid(),...B[o.b]}; Object.keys(b).forEach(k=>b[k]===undefined&&delete b[k]);
  const c=cs[0], base={...vacio(),expenses:o.ya?[a,b]:[a],subcats:c.subPon(o.ya?c.subPon({},b,"farmacia"):{},a,"farmacia")}, nu=nubeDe(); nu.filas=J(base.expenses); nu.blob=J(c.slimForCloud(base)); nu.rev=1;
  const l=movil(cs[0],nu),k=movil(cs[1],nu); for(const m of [l,k]){m.state=J(base);m.estado();} const de=(m,id)=>m.state.expenses.find(e=>e.id===id);
  const elige=()=>{R.t+=3e3;const e=de(l,a.id);l.state={...l.state,_savedAt:R.t,subcats:(c.subElige||c.subPon)(l.state.subcats,e,o.pone)};}, otra=()=>{ if(o.ya)return; R.t+=3e3; k.apunta(J(b)); k.state={...k.state,subcats:k.c.subPon(k.state.subcats,b,"farmacia"),_savedAt:R.t+=1e3}; };
  const f0=k.f; const con=(id,f)=>{ k.f=()=>de(k,id); f(); k.f=f0; }, ed=x=>con(a.id,()=>k.edita(M,x)); let z=null;
  const corrige=()=>{ R.t+=3e3; if(o.hace==="retira y da de alta otra"){ con(a.id,()=>k.borra(M)); z={...a,...ED[o.ed],id:uuid(),extId:"Z1"}; }
    else { ed(ED[o.ed]); if(o.hace==="corrige dos veces")ed(o.ed==="nombre"?{merchant:M+" Tres"}:o.ed==="fecha"?{date:"2026-12-23T12:00:00Z"}:{amount:26}); if(o.hace==="corrige y vuelve")ed(o.ed==="nombre"?{merchant:M}:o.ed==="fecha"?{date:a.date}:{amount:20}); if(/^corrige, retira/.test(o.hace)){ con(a.id,()=>k.borra(M)); z={...a,...ED[o.ed],id:uuid(),extId:"Z1"}; } }
    if(z){ R.t+=3e3; k.apunta(J(z)); k.state={...k.state,subcats:k.c.subPon(k.state.subcats,z,"farmacia"),_savedAt:R.t+=1e3}; } };
  const pasa=m=>{R.t+=2e3; if(o.gira)gira(nu); m.sinc(o.ord);}, parcial=nu.filas; l.red=k.red=false;
  if(o.antes==="L"){elige();otra();corrige();}else{otra();corrige();elige();} if(o.rein){l.reinicia();k.reinicia();} l.red=k.red=true; const v=o.sube==="LK"?[l,k]:[k,l]; if(o.parcial){ const t=nu.filas; k.sinc(o.ord); const tt=nu.filas; nu.filas=[]; l.estado(); nu.filas=tt; }
  v.forEach(pasa); const z7=movil(o.frio?V[2]:cs[2],nu); for(let i=0;i<3;i++){v.forEach(pasa);if(o.frio)pasa(z7);} pasa(z7);pasa(z7); v.forEach(pasa); const sigue=v.reduce((s,m)=>s+(m.sinc(o.ord)||0),0);
  const lee=m=>Object.fromEntries(m.state.expenses.filter(e=>!m.c.expenseIsTombstoned(e,m.c.expenseDeletedSet(m.state))).map(e=>[e.id.slice(9),{s:m.c.subOf(e,m.state)||"",k:m.c.keyOfExpense(e),v:[e.amount,e.category,e.date.slice(0,10),e.merchant]}]));
  return {a:a.id.slice(9),L:lee(l),K:lee(k),Z:lee(z7),sigue,mov:nu.blob.subMov}; };
let gana=0,igual=0,vez=0; const jj=JSON.stringify, cif=x=>jj(Object.entries(x).map(([i,e])=>[i,e.v]).sort()), subs=x=>jj(Object.entries(x).map(([i,e])=>[i,e.s]).sort());
for(const b in B)for(const ed in ED)for(const hace of HACE)for(const pone of ["dentista",null])for(const ya of [0,1])for(const ord of ["ef","fe"])for(const sube of ["LK","KL"])for(const antes of ["L","K"])for(const gir of [0,1])for(const mas of ["","frio","parcial","rein","mezcla K","mezcla L"]){
  if(vez++%+salto)continue; const o={b,ed,hace,pone,ya,ord,sube,antes,gira:gir,frio:mas==="frio",parcial:mas==="parcial",rein:mas==="rein"}, t=[b,ed,hace,pone,ya,ord,sube,antes,gir,mas];
  const cs=mas==="mezcla K"?[N[0],V[1],N[2]]:mas==="mezcla L"?[V[0],N[1],N[2]]:N; const p=mundo(V,o), r=mundo(cs,o), ids=Object.keys(p.L);
  ok("cifras, fechas y filas como la 337",cif(p.L)===cif(r.L)&&cif(p.K)===cif(r.K)&&cif(p.Z)===cif(r.Z),t);
  const comp=subs(p.L)===subs(p.K)&&subs(p.K)===subs(p.Z); if(comp)ok("los tres móviles iguales",subs(r.L)===subs(r.K)&&subs(r.K)===subs(r.Z),[t,r]); ok("deja de subir",r.sigue<=p.sigue,[t,r.sigue,p.sigue]);
  for(const m of ["L","K","Z"])for(const i of Object.keys(r[m])){ const s=r[m][i].s, w=(p[m][i]||{}).s, comparte=Object.keys(p[m]).some(j=>j!==i&&p[m][j]&&p[m][i]&&p[m][j].k===p[m][i].k);
    if(i!==r.a) ok("otra compra: como en la 337"+(comparte?" (misma clave)":""),s===w,[t,m,s,w]);
    else { ok("la corregida: la decisión o como en la 337",s===(pone||"")||s===w,[t,m,s,w]); if(w===(pone||""))ok("la 337 la conservaba: la rama también",s===w,[t,m,s,w]); if(m==="L"){ if(s===(pone||"")&&s!==w)gana++; else igual++; } } }
}
for(const k in cta)console.log(String(cta[k][0]).padStart(6),"mal de",cta[k][1],k); console.log("casos",n,"| la decisión se conserva donde la 337 la perdía",gana,"| igual",igual,"| mal",mal); process.exit(mal?1:0);
