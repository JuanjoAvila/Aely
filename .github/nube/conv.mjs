// Convivencia: A y C con la rama, B con la publicada que se diga (338 o 330). Nube única, cada móvil baja y sube solo si lo suyo difiere (como pushAppState).
import {V,N,base,viaja,gas,nota,dia,fila,dice,viejos,FILA,RECS,J} from "./arn.mjs";
const orden=o=>Array.isArray(o)?o.map(orden):o&&typeof o==="object"?Object.fromEntries(Object.keys(o).sort().map(k=>[k,orden(o[k])])):o;
const clave=(c,s)=>{ const v=J(c.slimForCloud(s)); delete v._savedAt; delete v.lastSync; if(c===N&&v.gemelos&&v.gemelosDicho) v.gemelos=v.gemelos.filter(g=>!(g.at<0)); return JSON.stringify(orden(v)); };
const L=process.argv[4]||"338"; let mal=0, sub={};
for(const rec of RECS) for(const k of (process.argv[5]||"0,497,498,499,500,503").split(",").map(Number)) for(const [q,mas] of [["misma",{}],["otra ref",{extId:"paid-2"}],["otra cuenta",{obAcc:"ES2",extId:"x2"}]]) for(const si of [true,false]) for(const quien of [0,1]) for(const cv of [[N,V,N],[V,V,V],[N,N,N]]){
 const c0=cv[0]; let st=base(c0,rec,"extracto","ES1"); st={...st,expenses:st.expenses.concat(nota(rec))}; const f={...FILA,...mas,possibleDup:true,possibleDupOf:"a"};
 // La importación llega con el registro ya lleno.
 st={...st,expenses:st.expenses.concat(f),gemelos:c0.pushGemelos(viejos(k),c0.gemelosDeImportacion([f],st.expenses))};
 // La fila del servidor: la importada, marcada; al contestar se corrige o se borra, como setExpenseDup.
 let filas=st.expenses.map(e=>fila(N,e)), nube=c0.sube(st,filas), subidas=0;
 const baj={...viaja(c0,st),expenses:filas}; let ms=[st,{...J(baj),bankTx:st.bankTx},J(baj)];
 const vuelta=R=>{ for(let r=0;r<R;r++) for(let i=0;i<3;i++){ const c=cv[i]; ms[i]=c.baja(ms[i],{...nube,expenses:filas}); const {expenses:_,...n}=nube; if(clave(c,ms[i])!==clave(c,n)){ nube=c.sube(ms[i],filas); subidas++; } } };
 vuelta(3); const antes=ms.map((m,i)=>gas(cv[i],m)); subidas=0;
 ms[quien]=dice(cv[quien],ms[quien],"b",si); filas=si?filas.filter(e=>e.id!=="b"):filas.map(e=>e.id==="b"?{...e,possibleDup:undefined}:e); const ya=gas(cv[quien],ms[quien]);
 { const c=cv[quien]; nube=c.sube(ms[quien],filas); }
 vuelta(6); const s6=subidas; vuelta(6); const fin=ms.map((m,i)=>gas(cv[i],m)), nom=cv.map(c=>c.nom).join("");
 const nuevo=N.baja({...J(baj),gemelos:[],deleted:[],expenses:[]},{...nube,expenses:filas}), frio=gas(N,nuevo), viva=N.fusionarGemelos([],nube.gemelos,nube.gemelosDicho).some(g=>g.at<0);
 const kk=nom+" subidas 6+6"; sub[kk]=Math.max(sub[kk]||0,subidas); 
 const ok=nom==="VVV"||fin.every((x,i)=>cv[i]===V||x===fin[0])&&(cv[quien]===V||fin[0]===ya&&frio===fin[0]&&viva)&&subidas-s6===0;
 if(!ok){ mal++; if(mal<25) console.log(nom,rec[0],k,q,si?"mismo":"distintos","contesta",quien,"antes",antes,"ya",ya,"fin",fin,"frio",frio,"viva",viva,"subidas",s6,subidas); }
}
console.log(L,"mal",mal,sub);
