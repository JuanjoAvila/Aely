// f157: la historia con la rama (al dia) y un movil viejo, contra la MISMA con dos moviles de la version vieja que ya conocieran las tres.
// EXIT 1 si algo sale distinto. SOLO=1: sin las que se cruzan (sin verlo A). SEQ=2: al azar, siempre sincronizados. uso: ideal.mjs <rama> <carpeta con 330,335,337,ideal330...> <azar> <semilla>. mal = el movil al dia, el que se actualiza o el frio dicen otra cosa.
import {arbol,movil,nubeDe,tx,empieza,uuid} from './lib.mjs'; const [,,pr,T,NA='0',SEM='1']=process.argv;
const PAR={podologia:'medico',parafarmacia:'farmacia',tapas:'cafe'}, X='Podologo Ruiz';
const N=await arbol(pr),IA=await arbol(T+'/idealA'),V={},I={}; for(const v of ['330','335','337']){V[v]=await arbol(T+'/'+v);I[v]=await arbol(T+'/ideal'+v);} V.rama=await arbol(pr);I.rama=await arbol(T+'/idealA');
const FILA={banco:(a)=>a.banco([tx('t1','2026-12-20',31,X)]),'los dos':(a,b)=>{const t=()=>[tx('t1','2026-12-20',31,X)];a.banco(t());b.banco(t());},'sin ref':(a)=>a.banco([tx('','2026-12-20',31,X)]),
 mano:(a)=>a.apunta({id:uuid(),date:'2026-12-20T12:00:00.000Z',amount:31,merchant:X,category:'salud',source:'manual',ent:'sabadell'})};
const CAT={podologia:['salud','coche','dentista','taller'],parafarmacia:['salud','coche','dentista','taller'],tapas:['bares','coche','restaurante','taller']};
// Un paso: [quien, que, valor] — v = sincronizan, a = el al dia, b = el viejo
const busca=m=>m.state.expenses.find(e=>!m.c.expenseIsTombstoned(e,m.c.expenseDeletedSet(m.state)));
function paso(m,que,x,id){ const e=busca(m); if(!e)return; const n=e.merchant,[c,c2,o]=CAT[id];
 ({sub:()=>m.sub(n,x==='@id'?id:x==='@otra'?o:x==='@par'?PAR[id]:null),cat:()=>m.cat(n,x?c2:c),imp:()=>m.edita(n,{amount:x}),fecha:()=>m.edita(n,{date:'2026-12-'+x+'T12:00:00.000Z'}),nom:()=>m.edita(n,{merchant:x}),red:()=>{m.red=!!x;},rein:()=>m.reinicia()})[que](); }
function corre(cA,cB,vv,id,fila,ord,H,salta){ empieza(); const saltos=new Set(); const nu=nubeDe(); let a=movil(cA,nu),b=movil(cB,nu); const v=()=>{a.sinc(ord);b.sinc(ord);}; v();
 FILA[fila](a,b); v();v(); if(CAT[id][0]!=='salud'){a.cat(X,CAT[id][0]);v();v();} a.sub(X,id); v();v();
 for(const [i,[q,k,x]] of H.entries()){ if(salta?salta.has(i):x==='@par'&&(e=>e&&(q==='a'?a:b).c.subOf(e,(q==='a'?a:b).state)===PAR[id])(busca(q==='a'?a:b))){saltos.add(i);continue;} if(q==='v')v(); else if(q==='sa')a.sinc(ord); else if(q==='sb')b.sinc(ord); else paso(q==='a'?a:b,k,x,id); }
 a.red=b.red=true; v();v();v(); const ve=m=>{const e=busca(m); return e?(m.c.subOf(e,m.state)||''):'(no)';}, din=m=>m.state.expenses.filter(e=>!m.c.expenseIsTombstoned(e,m.c.expenseDeletedSet(m.state))).map(e=>[e.amount,e.category,e.merchant,String(e.date).slice(0,10)].join()).sort().join('/');
 const vb=ve(b),vieja=[ve(a),din(a),din(b)]; b=b.cambia(cA); b.reinicia();a.reinicia(); v();v(); const z=movil(cA,nu); z.sinc();z.sinc(); return {saltos,a:vieja[0],vb,fin:[ve(a),ve(b),ve(z)],din:[vieja[1],vieja[2],din(z)].join(' # '),resto:Object.keys(nu.blob.subcats||{}).length}; }
const HF={}; const S=['v'], SOLO=process.env.SOLO;
const uno={'corrige importe':['b','imp',32],'corrige fecha':['b','fecha',18],'corrige nombre':['b','nom','Consulta Pies'],'quita':['b','sub',null],'elige otra':['b','sub','@otra'],'elige la pareja':['b','sub','@par'],'otra principal':['b','cat',1],'vuelve principal':['b','cat',0],
 'A corrige':['a','imp',40],'A quita':['a','sub',null],'A otra':['a','sub','@otra'],'A la misma':['a','sub','@id'],'A la pareja':['a','sub','@par'],'A principal':['a','cat',1]};
const nn=Object.keys(uno);
for(const i of nn){HF[i]=[uno[i],S,S];for(const j of nn){HF[i]&&(HF[i+' > '+j]=[uno[i],S,S,uno[j],S,S]);HF[i+' > '+j+' (sin verlo A)']=[uno[i],['sb'],uno[j],S,S];}}
for(const i of ['corrige importe','otra principal','elige otra','quita'])for(const j of ['elige otra','quita','vuelve principal','elige la pareja'])for(const k of ['quita','corrige fecha','elige la pareja','vuelve principal','A corrige'])HF[i+' > '+j+' > '+k]=[uno[i],S,S,uno[j],S,S,uno[k],S,S];
let sem=+SEM; const rnd=n=>{sem=(sem*1103515245+12345)%2147483648;return Math.floor(sem/2147483648*n);};
const cta={},visto={}; let n=0,mal=0,mdin=0,res=0;
function mira(nom,vv,id,fila,ord,H){ const r=corre(N,V[vv],vv,id,fila,ord,H),p=corre(IA,I[vv],vv,id,fila,ord,H,r.saltos); n++; const ig=r.a===p.a&&r.fin.every((x,i)=>x===p.fin[i]),d=r.din===p.din; if(d&&ig)return;
 if(!d)mdin++; mal++; const cls=!d?'DINERO':r.fin.map((x,i)=>x===p.fin[i]?'=':x===id&&p.fin[i]===PAR[id]?'ELEGIDA SU PAREJA':x===PAR[id]&&p.fin[i]===id?'SOLO SE VE LA PAREJA':x===id?'RESUCITA '+(p.fin[i]||'vacia'):!x?'PIERDE '+(p.fin[i]===id?'la nueva':'otra'):'OTRA').join('|'); const k=(/sin verlo/.test(nom)?'A LA VEZ ':'')+cls+(r.a!==p.a&&cls==='=|=|='?' solo antes de actualizar: '+r.a+' por '+p.a:''); cta[k]=(cta[k]||0)+1; if((visto[k]=(visto[k]||0)+1)<=3)console.log(k,'·',nom,vv,id,fila,ord,JSON.stringify([r.a,r.vb,r.fin,p.a,p.vb,p.fin])+(d?'':'\n '+r.din+'\n '+p.din)); }
if(+NA)for(let i=0;i<+NA;i++){ const H=[],L=2+rnd(7); for(let j=0;j<L;j++){ const u=nn[rnd(nn.length)],w=uno[u].slice(); if(w[1]==='imp')w[2]=32+rnd(9); if(w[1]==='fecha')w[2]=10+rnd(9); H.push(w); if(process.env.SEQ){H.push(...Array(+process.env.SEQ).fill(S));continue;} const s=rnd(6); if(s<3)H.push(S,S); else if(s===3)H.push(['sb']); else if(s===4)H.push(['sa']); if(!rnd(9))H.push(['b','red',0]); if(!rnd(5))H.push(['b','red',1]); if(!rnd(8))H.push([rnd(2)?'a':'b','rein',0]); }
 mira('azar '+JSON.stringify(H),(process.argv[6]||'330,335,337').split(',')[rnd((process.argv[6]||'330,335,337').split(',').length)],Object.keys(PAR)[rnd(3)],Object.keys(FILA)[rnd(4)],rnd(2)?'ef':'fe',H); }
else for(const vv of (process.argv[6]||'330,335,337').split(','))for(const id in PAR)for(const fila in FILA)for(const ord of ['ef','fe'])for(const h in HF)if(!SOLO||!/sin verlo/.test(h))mira(h,vv,id,fila,ord,HF[h]);
console.log(JSON.stringify(cta,null,1),'historias',n,'distintas de la ideal',mal,'dinero',mdin); process.exit(mal?1:0);
