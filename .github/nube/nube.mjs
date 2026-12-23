// Varios móviles, cada uno con su versión, contra una sola nube: los mismos pasos y el mismo orden que syncFromCloud (11), la
// lectura del banco y la subida con revisión. Todo con las funciones REALES de cada versión.
import {copia,orden,st,quienPaga,saldo,gastadoMes,mesesDe,plan} from "./comun.mjs";
const D="titular";
export const mismaFila=(x,e)=>x.date===e.date&&x.amount===e.amount&&x.merchant===e.merchant;
export const reloj={t:0,pon(d){ this.t=Date.parse(d+"T12:00:00+01:00"); },mas(){ return this.t+=60000; }};
export function nubeDe(V,s){ return {filas:copia(s.expenses),blob:copia({...V.c.slimForCloud(s),_savedAt:s._savedAt||1}),rev:1}; }
export function movil(V,s,nombre){ const m={V,nombre,red:true,cola:[],pedidas:[],s:copia(s)};
  const hoyDe=()=>{ const d=new Date(reloj.t);return [d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate()]; };
  m.hoy=()=>new Date(reloj.t).toISOString().slice(0,10);
  // Una acción de la persona: sella la hora, como `set()`.
  m.toca=f=>{ reloj.mas();V.pon(m.hoy());const r=f(m.s);if(r&&r!==m.s){ m.s={...r,_savedAt:reloj.t};return true; } return false; };
  // Como `setExpenseRecibo`: por fecha, importe, comercio y banco, nunca por id, que en el otro móvil puede ser distinto.
  // Y como `subirGasto`: si la fila aún no está en la nube, la sube con su marca (upsert por esa misma clave).
  m.marca=(e)=>m.cola.push(n=>{ const filas=n.filas.filter(x=>mismaFila(x,e)&&x.ent===e.ent&&/^ob/.test(x.source||''));if(!filas.length&&e.reciboId){ n.filas.push(copia(e));return; }filas.forEach(r=>{ if(e.reciboId) r.reciboId=e.reciboId;else delete r.reciboId; }); });
  m.enlaza=(id,fid,y,mm)=>m.toca(s=>{ const h=hoyDe(),dia=y*12+mm<h[0]*12+h[1]?new Date(Date.UTC(y,mm,0)).getUTCDate():h[2],l=V.c.linkFixedPayment(s,id,fid,y,mm,dia);if(l===s) return s;
    const k=V.c.marcarCargosEnlazados(l,y,mm,dia,id);k.subir.forEach(m.marca);return k.state; });
  m.suelta=(id,fid,y,mm)=>m.toca(s=>{ const h=hoyDe(),dia=y*12+mm<h[0]*12+h[1]?new Date(Date.UTC(y,mm,0)).getUTCDate():h[2],l=V.c.linkFixedPayment(s,id,null,y,mm,dia);
    const d=V.c.desmarcarCargoEnlazado(l,id,fid);if(d) m.marca(d.e);return d?d.state:l; });
  m.noEs=id=>m.toca(s=>{ const r=V.c.quitarCargoDeRecibo(s,id,reloj.t);if(r&&r.e) m.marca(r.e);return r?r.state:s; });
  m.veta=(f,clave,si)=>m.toca(s=>({...s,...V.c.reciboNoPon(s,[f+"|"+clave],si,reloj.t)}));
  m.banco=(txs,n)=>{ reloj.mas();V.pon(m.hoy());const h=hoyDe(),s={...m.s,bankTx:copia(txs)},g=V.c.reconcileFixedPaymentProofs(s,...h),k=V.c.marcarCargosEnlazados(g,...h);k.subir.forEach(m.marca);
    const r=V.c.planSyncDerived(k.state,m.s);m.s=r;m.dirty=1; };
  m.baja=n=>{ reloj.mas();V.pon(m.hoy());const prev=m.s,c=V.c,nube=copia(n.blob),k=c.keepCategoryChoices?c.keepCategoryChoices(prev.expenses,copia(n.filas),reloj.t):{prev:prev.expenses,incoming:copia(n.filas)};
    const lista=c.mergeExpensesFromCloud(k.prev,k.incoming,reloj.t,c.expenseDeletedSet(prev)).list,nuevo=(prev._savedAt||0)>(nube._savedAt||0);
    let b=nuevo?{...prev,expenses:lista}:{...prev,...nube,expenses:lista,bankTx:prev.bankTx};
    const p=c.planSyncPull({...prev,expenses:lista},nube,D,n.rev,false,nuevo);if(!p) throw new Error("plan inválido");Object.assign(b,p);
    const e=c.estadoSyncPull(prev,nube,D,n.rev,true,nuevo);
    if(e.fusion) e.fusion.claves.forEach(q=>{ if(Object.prototype.hasOwnProperty.call(e.fusion.estado,q)) b[q]=e.fusion.estado[q];else delete b[q]; });
    b._stateSync=e._stateSync;const g=c.fusionarGemelos(prev.gemelos,nube.gemelos);if(g!==b.gemelos) b.gemelos=g;
    if(prev.deleted||nube.deleted) Object.assign(b,c.lapidasUnion(prev,nube));if(prev.reciboNo||nube.reciboNo) Object.assign(b,c.reciboNoUnion(prev,nube));
    m.s=c.planSyncDerived(b,prev);
    // El efecto de 11-app-main: tras cualquier cambio de gastos o recibos, el cargo enlazado gana su marca y se sube.
    const f=c.marcarCargosEnlazados(m.s,...hoyDe());if(f.subir.length){ m.s=f.state;f.subir.forEach(m.marca);m.cola.splice(0).forEach(q=>q(n)); } };
  m.sube=n=>{ const lim=V.c.slimForCloud(m.s);if(orden(sinHora(lim))===orden(sinHora(n.blob))) return false;
    n.blob=copia({...lim,_savedAt:m.s._savedAt||reloj.t});const antes=n.rev;n.rev++;n.subidas=(n.subidas||0)+1;
    m.s=V.c.estadoSyncAck(V.c.planSyncAck(m.s,D,copia(n.blob),antes,n.rev),D,copia(n.blob),antes,n.rev);return true; };
  m.sinc=n=>{ if(!m.red) return false;m.cola.splice(0).forEach(f=>f(n));m.baja(n);return m.sube(n); };
  m.reinicia=()=>{ m.s=copia(m.s); };
  return m; }
const sinHora=b=>{ const {_savedAt,...x}=b;return x; };
// Lo que ve la persona, con ids: qué cargo paga cada mes, saldo, gastado, Plan y lo que propone.
export function ve(V,s,hoy,desde=2026*12+9,hasta=2027*12+4){ V.pon(hoy);const o={paga:{}};
  s.fixed.forEach(f=>{ o.paga[f.id]=mesesDe(desde,hasta).map(([y,m])=>quienPaga(V,s,f.id,y,m,hoy).replace(/^.*?(r-[^"|]+|id:[^"|]+).*$/,"$1")).join(" "); });
  o.saldo=saldo(V,s);o.gasto=gastadoMes(V,s,hoy);o.plan=plan(V,s,hoy);o.no=(s.reciboNo||[]).slice().sort().join();
  o.pruebas=s.fixed.map(f=>Object.values(f.paymentProofs||{}).map(p=>p.identity).sort());return o; }
