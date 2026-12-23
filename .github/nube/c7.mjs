// C7. `paymentProofs` sin tope: ningún hueco cercano libre, uno menos y uno más. Tras cada paso no desaparece nada guardado ni una decisión,
// y ningún mes deja de estar pagado. Uso: c7.mjs [días]
import {carga,disco,deGit,lleno,pruebas,copia,CAJON,FEB,VENCE,conQue,saldo,azar} from "./comun.mjs";
import {movil,nubeDe,reloj} from "./nube.mjs";
const N=carga(disco),V=carga(deGit),ma={},ej={},cu={casos:0,pasos:0,maxHuecos:0},enV={};
const mal=(M,q,x)=>{ if(M===V){ enV[q]=(enV[q]||0)+1;return; } ma[q]=(ma[q]||0)+1;(ej[q]=ej[q]||[]).length<3&&ej[q].push(x); };
const lista=s=>Object.values(pruebas(s)).map(p=>p.kind+"|"+p.identity).sort(),falta=(a,b)=>a.filter(x=>!b.includes(x)); // dos copias iguales de la misma prueba pueden quedar en una
const pagados=(M,s)=>VENCE.map(([y,m])=>conQue(M,s,y,m,FEB));
for(const day of [1,2,28,29,30,31]) for(const ex of [false,true]) for(let libres=0;libres<32;libres++) for(let extra=0;extra<4;extra++) for(const M of [V,N]){
  cu.casos++;let s=lleno(V,day,ex);const p=pruebas(s);VENCE.forEach(([y,m],i)=>{ if(libres>>i&1) delete p[y*12+m]; });
  // Un hueco más: decisiones a mano en los cajones de los lados y copias apartadas de otros meses.
  const una=Object.values(p)[0];if(una){ if(extra&1) p["v"+(CAJON-1)+"|"+una.identity]=copia(una);if(extra&2) p[CAJON+1]={...copia(una),identity:una.identity+"z",key:"otra"}; }
  s.fixed[0].paymentProofs=p;s.reciboNo=extra===3&&una?["gim|"+una.identity]:[];if(s.reciboNo.length) s.reciboNoAt={[s.reciboNo[0]]:1};
  cu.maxHuecos=Math.max(cu.maxHuecos,Object.keys(p).length);reloj.pon(FEB);s._savedAt=1;
  const n=nubeDe(V,s),A=movil(M,s,"A"),B=movil(V,s,"B"),nota=[day,ex,libres,extra];A.sinc(n);let antes=lista(A.s),pag=pagados(M,A.s),sal=saldo(M,A.s),no=(A.s.reciboNo||[]).slice().sort().join(),quito=[];
  const mira=(paso,suelto)=>{ cu.pasos++;const ya=lista(A.s),f=falta(antes,ya).filter(x=>x!==suelto);if(f.length) mal(M,"pierde una prueba: "+paso,[nota,f]);const g=pagados(M,A.s);
    if(!suelto) g.forEach((x,i)=>{ if(pag[i]&&!x) mal(M,"un mes deja de estar pagado: "+paso,[nota,i,pag,g]); });
    if((A.s.reciboNo||[]).slice().sort().join()!==no) mal(M,"pierde una decisión: "+paso,nota);antes=ya;pag=g; };
  const enl=id=>{ const a=new Set(antes),ok=A.enlaza(id,"gim",2027,2),x=ok&&lista(A.s).find(q=>q.startsWith("expense")&&!a.has(q));mira("enlazar "+id);return x; };
  const lb=enl("b"),conB=pagados(M,A.s);if(lb){ cu.enlazados=(cu.enlazados||0)+(M===N);
    A.sinc(n);mira("subir");B.sinc(n);if(!lista(B.s).includes(lb)) mal(M,"el otro móvil no ve el enlace",nota);B.sinc(n);A.sinc(n);mira("tras el otro móvil");A.banco(s.bankTx);mira("leer el banco");A.reinicia();mira("reiniciar");
    A.suelta("b","gim",2027,2);mira("deshacer",lb);if(M===N&&saldo(M,A.s)!==sal) mal(M,"deshacer no devuelve el saldo",[nota,sal,saldo(M,A.s)]); }
  enl("c");A.sinc(n);A.sinc(n);mira("segundo enlace");
}
console.log(JSON.stringify(cu),"candidata",JSON.stringify(ma),"publicada",JSON.stringify(enV));Object.entries(ej).forEach(([k,v])=>v.forEach(x=>console.log(k,JSON.stringify(x).slice(0,600))));process.exitCode=Object.keys(ma).length?1:0;
