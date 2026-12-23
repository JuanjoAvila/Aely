import {arbol,movil,copia,E,S,NOM,CAFE,AVISO,estado,nubeDe,mide,cats,pares,propone,num,AHORA} from "./lib2.mjs";
const c=await arbol(process.argv[2]), quiet=()=>new Promise(q=>setImmediate(q));
const show=(m)=>({pairs:pares(c,m.state),offers:propone(c,m.state),cats:cats(m.state),rows:m.state.expenses.filter(e=>num(e.id)<900).map(e=>[num(e.id),e.obAcc,e.extId,e.category]),money:mide(c,m.state)});
for(const action of ["none","manual-inv","manual-ocio","no"]) {
 c.__ahora=AHORA;
 const s=estado([NOM,CAFE,AVISO,E(1,.47),S(2,.47)]),n=nubeDe(s),A=movil(c,copia(s),n);
 A.sinc();A.div(1);await quiet();A.sinc();
 n.filas=n.filas.map(x=>num(x.id)===1?{...x,obAcc:"TR1",extId:"tr1"}:num(x.id)===2?{...x,obAcc:"TR2",extId:"tr2"}:x);
 const B=movil(c,estado(copia(n.filas),copia(n.blob)),n);B.sinc();A.sinc();B.sinc();
 const different=show(A);
 if(action==="manual-inv")A.cat(2,"inversion");
 if(action==="manual-ocio")A.cat(2,"ocio");
 if(action==="no")A.no(1);
 await quiet();A.sinc();B.sinc();const edited=show(A);
 n.filas=n.filas.map(x=>num(x.id)===2?{...x,obAcc:"TR1"}:x);
 const C=movil(c,estado(copia(n.filas),copia(n.blob)),n);
 for(let i=0;i<3;i++){B.sinc();A.sinc();C.sinc();}
 console.log(JSON.stringify({action,different,edited,A:show(A),B:show(B),C:show(C)}));
}

