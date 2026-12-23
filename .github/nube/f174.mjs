// f174: los tres pasos de la despensa SIN deudas enlazadas. Datos inventados, nube en memoria, sin ventanas.
// node prueba.mjs <pc> [movil] [control]   pc/movil = 330 | 336 | 338 | ruta de una carpeta public ya construida.
// «F:» delante del PC (F:338, F:E:/ruta/public) le hace apartar la pareja como la 330: sirve para una version que ya no la aparta sola.
// EXIT 0 verde · 1 rojo (abrir el PC vacia lo guardado) · 2 la prueba no vale (no llego a montarse el caso).
import {abreNav,cierra,nube,aparato,espera,base,cp,banco,DIR,forzados} from './f174-arnes.mjs';
const [pc='330',mv='338',modo='']=process.argv.slice(2);
for(const v of [pc,mv]) if(!DIR[v]) DIR[v]=v.startsWith('F:')?(DIR[v.slice(2)]||v.slice(2)):v;
let k=0; const D=d=>'2026-12-'+String(d).padStart(2,'0'), t=(d,a,m,x={})=>Object.assign({ext_id:'s-'+(++k),date:D(d),amount:a,merchant:m,note:'',concept:m,card:a>0,status:'BOOK'},x);
const usa=async A=>{ await A.p.evaluate(()=>document.querySelector('.page-live [data-testid=despensa-franja] .btn')?.click()); await espera(3500); };
const ve=m=>JSON.stringify({despensa:m.desp,tarjeta:m.franja,ofrece:m.oferta,apartado:m.aho,libre:m.libre,texto:m.card});
let mal=0; const di=(...a)=>console.log(...a), ok=(b,q)=>{ di(b?'  VERDE':'  ROJO ',q); if(!b) mal++; };
const n=nube(null), enNube=()=>n.desp().reduce((s,x)=>s-x.amount,0);
let sal=2, A, B;
await abreNav();
try{
 n.links=[banco('Sabadell','ES-SAB',1700,[t(1,-1630,'Nomina Empresa SL',{card:false}),t(6,600,'Alquiler sintetico',{card:false}),t(5,500,'Super inventado'),t(18,350,'Tienda inventada'),t(20,modo==='control'?170:210,'Tienda segunda')]),
  banco('Trade Republic','DE-TR',300,modo==='control'?[t(12,3,'Cafe inventado')]:[t(12,-40,'Movimiento',{card:false}),t(12,40,'Movimiento',{card:false})])];
 const st=base({hasBankLink:true,lastBankSync:Date.now()-3600e3,accounts:[{id:'x',name:'Sabadell',ent:'sabadell',value:1700,role:'ambos',spendFrom:true},{id:'tr',name:'Trade Republic',ent:'trade_republic',value:300,role:'inversion',rewardInv:'i1'}],
  investments:[{id:'i1',name:'Fondo inventado',ent:'trade_republic',kind:'etf',value:500,invested:500,units:5,price:100}]});
 n.row={user_id:st._historyOwner,data:Object.assign(cp(st),{expenses:undefined,bankTx:undefined}),updated_at:'2026-12-23T09:00:00.000Z'};
 di('#### PC',pc,'· movil',mv,modo);
 A=await aparato(n,mv,'movil',{local:cp(st)}); await A.conecta(); await espera(6000); await usa(A);
 let m=await A.mira(); const puesto=m.desp; di('0 movil usada',ve(m),'nube',enNube());
 if(!(puesto>0)||enNube()!==puesto) throw new Error('no se monto el caso: el movil no llego a guardar nada');
 await A.vis('hidden'); await espera(500);
 B=await aparato(n,pc,'pc',{movil:false}); await espera(5000); di('1 PC entra',ve(await B.mira()),'nube',enNube());
 if(pc.startsWith('F:')&&!(forzados.has(pc)&&await B.p.evaluate(()=>window.__nF>0)&&(await B.mira()).aho>0)) throw new Error('el PC forzado no aparto la pareja');
 ok(enNube()===puesto,'paso 1: abrir el PC no cambia lo guardado en la nube');
 await B.vis('hidden'); await espera(500); await A.vis('visible'); await espera(5000); m=await A.mira(); di('1 movil vuelve',ve(m),'nube',enNube());
 ok(m.desp===puesto&&!m.franja,'paso 1: el movil la conserva y no vuelve a ofrecer la tarjeta');
 if(m.franja){ await usa(A); m=await A.mira(); di('2 movil pulsa',ve(m),'nube',enNube()); }
 const antes=m.desp; await A.vis('hidden'); await espera(500);
 await B.p.goto(new URL('/?canal=beta',B.p.url()).href); await B.p.waitForFunction(()=>!document.getElementById('mc-load')&&document.querySelector('.botnav'),null,{timeout:25000}); await espera(5500);
 di('3 PC «con la beta»',ve(await B.mira()),'nube',enNube(),'canal',await B.p.evaluate(()=>mcChannel()));
 di('3 movil sin volver a leer',ve(await A.mira()));
 ok(enNube()===antes,'paso 3: volver a abrir el PC no cambia lo guardado en la nube');
 await A.vis('visible'); await espera(5000); m=await A.mira(); di('4 movil al volver',ve(m),'nube',enNube());
 ok(m.desp===antes&&!m.franja,'paso 3: el movil la conserva al volver');
 const er=A.errs.concat(B.errs); if(er.length) di('errores de pagina',er.join(' | '));
 sal=mal?1:0;
}catch(e){ di('NO VALE',e.message.slice(0,300)); }
di(sal===0?'VERDE':sal===1?'ROJO '+mal+' de 4':'SIN RESULTADO'); await cierra(); process.exit(sal);
