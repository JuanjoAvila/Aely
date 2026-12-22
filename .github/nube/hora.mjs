// TEMPORAL: pone los dos móviles a una hora fija y apunta qué claves cambia cada subida.
import fs from 'node:fs';
const f='e2e/dos-moviles-relojes.spec.mjs';let s=fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');
const pon=(a,b)=>{if(s.split(a).length!==2)throw Error('ancla '+a);s=s.replace(a,()=>b);};
pon("const h=await dosMoviles(browser,baseURL,info,{[segundo]:desfase});","const OFF=Date.parse(process.env.HORA)-Date.now();const h=await dosMoviles(browser,baseURL,info,{[primero]:OFF,[segundo]:OFF+desfase});");
pon("){nube.row=copy(body);data=[{updated_at:body.updated_at}];entry.ok=true;}","){const a=row.data,b=body.data;const ks=[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k]));console.log('SUBE',actor,body.updated_at,JSON.stringify(Object.fromEntries(ks.filter(k=>!['_savedAt','_stateSync'].includes(k)).map(k=>[k,[a[k],b[k]]]))).slice(0,900));nube.row=copy(body);data=[{updated_at:body.updated_at}];entry.ok=true;}");
pon("await P.waitForTimeout(PEEK_TEST_MS*3);","await P.waitForTimeout(25000);console.log('SUBIDAS TOTALES',h.requests.filter(r=>r.ok).length,'CONFLICTOS',h.requests.filter(r=>r.conflict).length,'SALDOS',await h.saldo(P,'x'),await h.saldo(S,'x'),saldoNube());");
fs.writeFileSync(f,s);
