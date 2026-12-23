/* La regla contra sí misma, sin motor: 60 ciclos seguidos, un pagador, nóminas hasta `j` días antes o después. Cada vencimiento, una vez. */
import {debe2,vencimientos,num,ymd} from "./motor3.mjs"; import {finDeMes as F} from "./motor4.mjs";
let sem=7; const rnd=()=>{ sem=(sem+0x6D2B79F5)|0; let t=Math.imul(sem^sem>>>15,1|sem); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }, r={series:0,ciclos:0,perdidos:0,repetidos:0,"ciclos a cero":0,"no iguales con 2 o 3 abonos":0}, atras={};
for(let v=0;v<120;v++){
  const base=[25,27,28,29,30,31][v%6], j=v%4, cob=[]; for(let i=0;i<61;i++){ const y=2026+Math.floor(i/12), m=i%12+1; cob.push(ymd(num(y,m,Math.min(base,F(y,m)))+Math.round((rnd()*2-1)*j))); }
  for(const day of [1,5,15,25,26,27,28,29,30,31]){
    const it=vencimientos({freq:"mes",amount:.01,day},false,cob[60]), vistos=[]; r.series++;
    for(let i=0;i<60;i++){
      const c=cob.slice(0,i+1), hoy=ymd(num(...cob[i+1])-1), q=debe2(c,hoy,it); vistos.push(...q.meses); r.ciclos++; if(!q.plan) r["ciclos a cero"]++;
      if(v<24&&JSON.stringify(debe2(c.flatMap(k=>[k,k,k]),hoy,it))!==JSON.stringify(q)) r["no iguales con 2 o 3 abonos"]++;
      for(const k of [1,2,3,6,12,24]) if(debe2(c.slice(-1-k),hoy,it).plan!==q.plan) atras[k]=(atras[k]||0)+1;
    }
    const u=new Set(vistos); r.repetidos+=vistos.length-u.size; for(let k=Math.min(...u);k<=Math.max(...u);k++) if(!u.has(k)) r.perdidos++;
  }
}
console.log(r,"otra cifra si solo se miran k ciclos atrás:",atras);
