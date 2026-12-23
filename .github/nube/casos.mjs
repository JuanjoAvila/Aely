// C1, C3, C4 y C8 con las funciones reales. uso: casos.mjs <335> <337> <rama>
import {arbol,movil,nubeDe,tx,empieza,J,R,uuid} from "./lib.mjs"; import {historia,rnd,corre,parte,din,todo} from "./mundo.mjs";
const [,,p5,p7,pr]=process.argv, A5=await arbol(p5),A7=await arbol(p7),N=await arbol(pr), otro=new Map([[A5,await arbol(p5)],[A7,await arbol(p7)],[N,await arbol(pr)]]), ter=new Map([[A5,await arbol(p5)],[A7,await arbol(p7)],[N,await arbol(pr)]]), corre2=(x,y,h)=>corre(x,otro.get(y),h,ter.get(x)); let mal=0,n=0; const cta={}, malos={};
const ok=(g,b,t,x)=>{ n++; cta[g]=(cta[g]||0)+1; if(!b){mal++; malos[g]=(malos[g]||0)+1; if(malos[g]<=2)console.log("MAL",g,t,x===undefined?"":JSON.stringify(x).slice(0,700));} };
const P=m=>parte(m.ve()), dn=v=>din(v);
// ---------- C3: estado escrito por la publicada, abierto por la rama sin leer nada; alternar; ida y vuelta
for(const [nom,V] of [["335",A5],["337",A7]]) for(let s=0;s<1500;s++){
  const w=corre2(V,V,historia(rnd(7e6+s))), a=w.M.A, nu=w.nu, antes=P(a);
  // lo que viaja: slimForCloud + JSON, y los gastos aparte
  const x=a.cambia(N); x.state=Object.assign(J(N.slimForCloud(a.state)),{expenses:J(a.state.expenses),_stateSync:J(a.state._stateSync)});
  ok("C3 abre sin leer "+nom,todo(P(x))===todo(antes),s,[antes,P(x)]);
  let m=a, prev=null; const vistas=[];
  for(let i=0;i<8;i++){ m=m.cambia(i%2?V:N); m.sinc(i%3?"ef":"fe"); vistas.push(todo(P(m))); }
  ok("C3 alterna 8 "+nom,new Set(vistas).size===1&&vistas[0]===todo(antes),s,[antes,vistas]);
  m=m.cambia(V); m.reinicia(); m.sinc(); const v1=todo(P(m)); m=m.cambia(N); m.sinc(); ok("C3 vuelve y regresa "+nom,v1===todo(antes)&&todo(P(m))===v1,s);
  const c=movil(ter.get(V),nu); c.sinc();c.sinc(); if(todo(P(w.C))===todo(antes)&&todo(P(w.M.B))===todo(antes)) ok("C3 otro en la publicada "+nom,todo(P(c))===todo(antes),s,[antes,P(c)]);
}
// lo que escribió la rama, abierto por la publicada: mismas cifras, nunca un texto raro; y al volver no se ha perdido
for(const [nom,V] of [["335",A5],["337",A7]]) for(let s=0;s<1500;s++){
  const w=corre2(N,N,historia(rnd(8e6+s))), antes=P(w.M.A); let m=w.M.A; const v=[];
  for(let i=0;i<8;i++){ m=m.cambia(i%2?N:V); m.sinc(i%3?"ef":"fe"); v.push(P(m)); }
  ok("C3 rama a "+nom+", cifras",v.every(z=>dn(z)===dn(antes)),s,[antes,v[0]]);
  ok("C3 rama a "+nom+", sin claves crudas",v.filter((_,i)=>!(i%2)).every(z=>z.every(y=>!y.s||antes.find(q=>q.id===y.id).s===y.s)),s,v[0]);
  ok("C3 rama tras pasar por "+nom,v.filter((_,i)=>i%2).every(z=>todo(z)===todo(antes)),s,[antes,v[1],v[7]]);
}
// ---------- C4: dos sin red con respuestas contrarias y un tercero
const COM=[["Cafeteria Luna",2.4,"bares",["cafe","copas","tapas","restaurante",null]],["Podologo Ruiz",31,"salud",["podologia","farmacia","dentista",null]],["Parafarmacia Luz",12,"salud",["parafarmacia","farmacia",null]],["Bar Sol",9,"bares",["tapas","copas",null]]];
for(const [nom,cA,cB,viejo] of [["rama+rama",N,N,0],["rama+rama, gasto de antes",N,N,1],["rama+337",N,A7,1],["rama+335",N,A5,1],["337+337",A7,A7,1]])
for(const c1 of COM)for(const c2 of COM)if(c1!==c2)for(const x of c1[3])for(const y of c1[3])if(x!==y)for(const orden of ["AB","BA"])for(const eds of [null,{amount:1},{date:"2026-12-08"}])for(const tarde of [0,1]){
  const sabe=(c,v)=>c===N||!["tapas","podologia","parafarmacia"].includes(v); if(!sabe(cA,x)||!sabe(cB,y))continue;
  empieza(); const nu=nubeDe(), a0=movil(viejo?A7:cA,nu), g=[tx("t1","2026-12-14",c1[1],c1[0]),tx("t2","2026-12-15",c2[1],c2[0])];
  a0.sinc(); a0.banco(g); a0.sinc(); let a=a0.cambia(cA); const b=movil(otro.get(cB),nu); a.sinc(); b.sinc(); b.sinc(); a.sinc();
  const id1=a.f(c1[0]).id, id2=a.f(c2[0]).id; a.red=false; b.red=false; R.t+=5e3;
  const muda=(m,v)=>{ const antes=m.dentro(c1[0]); if(antes===(v||""))return false; m.sub(c1[0],v); return m.dentro(c1[0])===(v||""); };
  const ha=muda(a,x); R.t+=5e3; const hb=muda(b,y); if(!ha||!hb)continue; // si ya estaba puesta, no hay respuestas contrarias
  R.t+=5e3; if(eds)a.edita(c2[0],eds.amount?{amount:c2[1]+1}:eds);
  a.red=b.red=true; const lec=orden==="AB"?[a,b]:[b,a]; const guarda=tarde?nu.filas.splice(1,1):[];
  lec[0].sinc(); lec[1].sinc(); nu.filas.push(...guarda.filter(f=>!nu.filas.some(q=>q.id===f.id)));
  for(let i=0;i<3;i++){a.sinc();b.sinc();} a.reinicia();b.reinicia(); a.sinc();b.sinc(); const cc=movil(ter.get(cA),nu); cc.sinc();cc.sinc();
  const [va,vb,vc]=[a,b,cc].map(P), s1=v=>(v.find(z=>z.id.endsWith(id1.slice(9)))||{}).s, t=[c1[0],x,y,orden,eds,tarde];
  ok("C4 cifras e ids "+nom,dn(va)===dn(vb)&&dn(vb)===dn(vc),t,[va,vb,vc]);
  if(cB===N||cB===cA)ok("C4 iguales los tres "+nom,todo(va)===todo(vb)&&todo(vb)===todo(vc),t,[va,vb,vc]);
  else ok("C4 rama y tercero iguales "+nom,todo(va)===todo(vc),t,[va,vc]);
  const z=eds?x:y; if(!(cB!==N&&y===null)) ok("C4 manda "+(eds?"quien guardó el último ":"la última ")+nom,s1(va)===(z||""),t,[va,vb]);
  else if(cB!==N&&y===null) ok("C4 quita la publicada: vacía o la del otro "+nom,["",x||""].includes(s1(va)),t,va);
}
// ---------- C8: la persona toca en medio
const MED=[["renombrar",m=>m.edita("Cafeteria Luna",{merchant:"Luna de Pepe"}),"Luna de Pepe","="],["fecha",m=>m.edita("Cafeteria Luna",{date:"2026-12-09"}),null,"="],["importe",m=>m.edita("Cafeteria Luna",{amount:3.1}),null,"="],
 ["principal y vuelta",m=>{m.cat("Cafeteria Luna","ocio");m.cat("Cafeteria Luna","bares");},null,""],["principal",m=>m.cat("Cafeteria Luna","super"),null,""],["quitar",m=>m.sub("Cafeteria Luna",null),null,""],["elegir otra",m=>m.sub("Cafeteria Luna","copas"),null,"copas"],
 ["quitar y volver a poner",m=>{m.sub("Cafeteria Luna",null);m.sub("Cafeteria Luna","cafe");},null,"cafe"],["borrar y deshacer",m=>{const e=m.f("Cafeteria Luna"),s=m.state;m.borra("Cafeteria Luna");m.state=Object.assign({},m.state,{expenses:s.expenses,deleted:s.deleted,deletedAt:s.deletedAt});m.apuntaFila(e);},null,"="],["reabrir",m=>m.reinicia(),null,"="]];
for(const [n1,f1,m1,e1] of MED)for(const [n2,f2,m2,e2] of [["nada",()=>{},null,"="]].concat(MED.filter(z=>!/renombrar/.test(z[0]))))for(const quien of ["A","B"])for(const cz of [N,A7,A5]){
  if(m1&&n2!=="nada")continue; const cor=/fecha|importe/; if(cz!==N&&(cor.test(n1)||cor.test(n2))&&n1===n2)continue;
  empieza(); const nu=nubeDe(),a=movil(N,nu),b=movil(otro.get(N),nu); [a,b].forEach(m=>{m.apuntaFila=e=>{ if(!nu.filas.some(q=>q.id===e.id))nu.filas.push(J(e)); };});
  const g=[tx("t1","2026-12-14",2.4,"Cafeteria Luna"),tx("t2","2026-12-15",31,"Podologo Ruiz")]; a.sinc();a.banco(g);a.sinc();b.sinc();b.sinc();
  const z=cz===N?null:movil(cz,nu); if(z){z.sinc();z.sinc();} // un tercero en la publicada, solo leyendo y subiendo
  let esp=a.dentro("Cafeteria Luna"); ok("C8 nace puesta",esp==="cafe"&&a.dentro("Podologo Ruiz")==="podologia",0);
  const id=a.f("Cafeteria Luna").id, q=quien==="A"?a:b, pasa=(m,f,e)=>{ f(m); if(e!=="=")esp=e&&(m.f("Cafeteria Luna")||m.f("Luna de Pepe")).category!=="bares"?"":e; };
  pasa(a,f1,e1); a.sinc();b.sinc();if(z)z.sinc();a.sinc();b.sinc(); if(q.f("Cafeteria Luna"))pasa(q,f2,e2);
  for(let i=0;i<3;i++){a.sinc();b.sinc();if(z)z.sinc();} a.banco(g);b.banco(g); const k=movil(ter.get(N),nu);k.sinc();k.sinc();a.sinc();b.sinc();
  const v=[a,b,k].map(P), sd=v.map(y=>(y.find(w=>w.id.endsWith(id.slice(9)))||{}).s);
  ok("C8 se conserva"+(z?" con un "+(cz===A7?"337":"335")+" mirando":""),sd.every(y=>y===esp)&&v.every(y=>y.length===2)&&dn(v[0])===dn(v[1])&&dn(v[1])===dn(v[2]),[n1,n2,quien],{esp,sd,v:v[0]});
  a.banco(g.concat([tx("t9","2026-12-18",12,"Parafarmacia Luz")])); ok("C8 la regla sigue",a.dentro("Parafarmacia Luz")==="parafarmacia",[n1,n2]);
}
// ---------- C1: el gemelo falso, cambiando un solo dato
const base=tx("t1","2026-12-14",2.4,"Cafeteria Luna",{status:"PDNG"});
const CLON=[["banco",{ent:"revolut"}],["cuenta, misma ref",{id:"t1",acc:"B"}],["ref",{id:"t2"}],["fecha posterior",{id:"t2",date:"2026-12-17"}],["fecha anterior",{id:"t2",date:"2026-12-12"}],["importe",{id:"t2",amount:2.5}],["comercio con titular",{id:"t2",merchant:"Cafeteria Luna Ana Prueba"}],["otro comercio",{id:"t2",merchant:"Cafeteria Sol"}],["concepto",{id:"t2",concept:"Ana Prueba"}],["pasa a firme",{id:"t2",status:"BOOK",date:"2026-12-15"}],["pasa a firme, misma ref",{status:"BOOK"}]];
const TOCA=[["sin tocar",()=>{}],["quitada",m=>m.sub("Cafeteria Luna",null)],["otra",m=>m.sub("Cafeteria Luna","copas")],["principal a mano",m=>m.cat("Cafeteria Luna","ocio")],["importe a mano",m=>m.edita("Cafeteria Luna",{amount:3})]];
for(const [t,f] of TOCA)for(const [cn,ca] of CLON)for(const prueba of ["con extracto","sin extracto"])for(const junto of [0,1]){
  const vs=[A5,A7,N].map(c=>{ empieza(); const nu=nubeDe(),a=movil(c,nu),b=movil(otro.get(c),nu), cl=Object.assign({},base,ca); a.sinc();a.banco([base]);a.sinc();b.sinc();b.sinc(); f(a); const s0=a.dentro("Cafeteria Luna"), id0=(a.f("Cafeteria Luna")||{}).id; a.sinc();b.sinc();
    a.banco(junto?[base,cl]:[cl]); if(prueba==="sin extracto"){delete a.state.bankTx;} a.sinc();b.sinc();a.reinicia();a.sinc();b.sinc();a.sinc(); const v=P(a); return {v,vb:P(b),s0,s1:(v.find(z=>z.id===(id0||"").slice(9))||{}).s}; });
  const tt=[t,cn,prueba,junto]; ok("C1 cuenta igual que la 337",dn(vs[2].v)===dn(vs[1].v)&&dn(vs[2].vb)===dn(vs[1].vb),tt,[vs[1].v,vs[2].v]); ok("C1 cuenta igual que la 335",dn(vs[2].v)===dn(vs[0].v),tt,[vs[0].v,vs[2].v]);
  if(dn(vs[1].v)===dn(vs[1].vb))ok("C1 los dos móviles iguales",todo(vs[2].v)===todo(vs[2].vb),tt,[vs[2].v,vs[2].vb]); ok("C1 la primera no cambia",vs[2].s1===undefined?vs[1].s1===undefined:vs[2].s1===vs[2].s0,tt,vs[2]);
}
Object.keys(cta).forEach(k=>console.log(String(malos[k]||0).padStart(5),"mal de",cta[k],k)); console.log("casos",n,"mal",mal); process.exit(mal?1:0);
