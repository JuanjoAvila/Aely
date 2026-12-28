// F6 (3/12/2026): cada descarte del ingest deja UNA línea JSON en los logs de la función, y esa
// línea no lleva nada de la notificación. Handler real; SDK y almacenamiento sintéticos, sin red.
const runtime=Deno as unknown as Record<string,any>;
let handler:(req:Request)=>Promise<Response>;
let activeDb:any;
runtime.serve=(f:any)=>{handler=f;return {};};
Deno.env.set('INGEST_NATIVE_TWINS','');
Deno.env.set('SUPABASE_URL','https://synthetic.invalid');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY','synthetic');
(globalThis as any).__ingestSyntheticClient=()=>activeDb;
await import('./index.ts');

const USER='00000000-0000-4000-8000-0000000c0de9';
const TOKEN='token-sintetico-secreto';
function storage(opts:any={}){
 const from=(name:string)=>{const q:any={cols:'*'};const api:any={
  select(cols='*'){q.cols=cols;return api;},eq(k:string,v:any){if(k==='token')q.token=v;return api;},in(){return api;},gte(){return api;},lte(){return api;},lt(){return api;},
  limit(){return api;},range(){return api;},order(){return api;},abortSignal(){return api;},insert(){q.write=true;return api;},upsert(){q.write=true;return api;},update(){return api;},delete(){return api;},
  async maybeSingle(){if(name==='ingest_tokens'&&opts.claveCaida)return {data:null,error:{code:'57014',message:'sintetico'}};return name==='ingest_tokens'?{data:opts.noUser||q.token!==TOKEN?null:{user_id:USER},error:null}:name==='app_state'?{data:{data:{accounts:[],settings:{}}},error:null}:{data:null,error:null};},
  then(resolve:any,reject:any){const ack=name==='expenses'&&q.cols==='id,fecha,importe,comercio,source'&&opts.ack;const nueva=name==='expenses'&&q.write&&!opts.sinFila;const tras=name==='expenses'&&String(q.cols).includes('created_at')&&!opts.sinRelectura;const previa=name==='expenses'&&q.cols==='fecha'&&opts.parecido;return Promise.resolve({data:ack?[{id:'fila-previa',fecha:'x',importe:1,comercio:'x',source:'macrodroid'}]:nueva?[{id:'fila-nueva'}]:tras?[{id:'fila-nueva',fecha:'2026-12-03T10:00:00.000Z',importe:37.41,created_at:'2026-12-03T10:00:01.000Z',source:'ob:trade_republic#dup'}]:previa?[{fecha:'2026-12-03T10:00:00.000Z'}]:[],error:null}).then(resolve,reject);}};return api;};
 return {from,rpc:(_n:string,a:any)=>Promise.resolve({data:opts.frenado||(opts.topeDia&&String(a?.p_bucket).startsWith('ingest-user-day:'+USER))?false:true,error:null})};
}
let ultima:any=null;
async function post(db:any,body:any,headers:Record<string,string>={'x-ingest-token':TOKEN}){
 activeDb=db;const lines:string[]=[];const warn=console.warn;console.warn=(...a:unknown[])=>{lines.push(a.map(String).join(' '));};
 try{const r=await handler(new Request('https://synthetic.invalid/ingest',{method:'POST',headers,body:JSON.stringify(body)}));ultima={status:r.status,data:await r.json()};}
 finally{console.warn=warn;}
 return lines.filter(l=>l.includes('"ingest_descarte"')).map(l=>JSON.parse(l));
}
function equal(actual:any,expected:any,label:string){if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error(label+': expected '+JSON.stringify(expected)+', actual '+JSON.stringify(actual));}
// Nada de esto puede salir en un log: importes en sus dos grafías, comercio, frases, token y usuario entero.
const PROHIBIDO=['37,41','37.41','4321','COMERCIO SECRETO','Has gastado','intereses','Tus',TOKEN,USER];
function limpio(logs:any[],label:string){const s=JSON.stringify(logs);for(const p of PROHIBIDO)if(s.includes(p))throw Error(label+': el log filtra «'+p+'» → '+s);}

const casos:[string,any,any,Record<string,string>|undefined,string][]=[
 ['sin token',{},{texto:'Has gastado 37,41 € en COMERCIO SECRETO'},{},'sin token'],
 ['token inválido',{noUser:true},{texto:'Has gastado 37,41 € en COMERCIO SECRETO'},undefined,'token inválido'],
 ['clave sin comprobar por un tropiezo de la base',{claveCaida:true},{texto:'Has gastado 37,41 € en COMERCIO SECRETO'},undefined,'clave sin comprobar'],
 ['freno por IP',{frenado:true},{texto:'Has gastado 37,41 € en COMERCIO SECRETO'},undefined,'demasiadas peticiones'],
 // #826 fila 14: con altas abiertas, tope diario por persona, con motivo propio y 429.
 ['tope diario por persona',{topeDia:true},{texto:'Has gastado 37,41 € en COMERCIO SECRETO'},undefined,'tope diario'],
 ['cuerpo anunciado demasiado grande',{},{texto:'Has gastado 37,41 € en COMERCIO SECRETO'},{'x-ingest-token':TOKEN,'content-length':'999999'},'cuerpo demasiado grande'],
 ['ruido de TR',{},{fuente:'tr',texto:'Tus intereses de 37,41 € ya están en tu cuenta',titulo:'Trade Republic'},undefined,'ruido:'],
 ['TR sin importe',{},{fuente:'tr',texto:'Has gastado en COMERCIO SECRETO',titulo:'Trade Republic'},undefined,'sin importe'],
 ['Wallet sin importe',{},{fuente:'wallet',texto:'Pago hecho',titulo:'COMERCIO SECRETO'},undefined,'wallet: sin importe reconocible'],
 ['Wallet sin tipo de cambio',{},{fuente:'wallet',texto:'4321,00 TRY',titulo:'COMERCIO SECRETO'},undefined,'sin tipo de cambio'],
 ['conflicto exacto sin fila nueva',{sinFila:true},{fuente:'tr',texto:'Has gastado 37,41 € en COMERCIO SECRETO',titulo:'Trade Republic'},undefined,'dup: conflicto exacto sin nueva fila'],
 ['relectura anti-duplicado sin la fila',{sinRelectura:true},{fuente:'tr',texto:'Has gastado 37,41 € en COMERCIO SECRETO',titulo:'Trade Republic'},undefined,'anti-dup: comprobación pendiente'],
 ['duplicado legacy conservado',{parecido:true},{fuente:'tr',texto:'Has gastado 37,41 € en COMERCIO SECRETO',titulo:'Trade Republic'},undefined,'dup legacy: candidato conservado'],
 ['mismo evento nativo ya guardado',{ack:true},{fuente:'tr',evento:'v1_repetido',texto:'Has gastado 37,41 € en COMERCIO SECRETO',titulo:'Trade Republic'},undefined,'dup: mismo evento nativo'],
];
for(const [nombre,opts,body,headers,motivo] of casos)Deno.test('F6 descarte deja rastro: '+nombre,async()=>{
 const logs=await post(storage(opts),body,headers);
 equal(logs.length,1,nombre+': una línea por descarte');
 if(!String(logs[0].motivo).startsWith(motivo))throw Error(nombre+': motivo '+logs[0].motivo);
 limpio(logs,nombre);
 if(motivo==='clave sin comprobar')equal([ultima.status,ultima.data.error],[503,'datos_no_disponibles'],nombre+': el móvil lo reintenta');
 if(motivo==='tope diario')equal([ultima.status,ultima.data.error],[429,'tope diario'],nombre+': 429 claro');
 // Con usuario resuelto, la cola del id basta para correlacionar con app_events sin exponerlo.
 if(!['sin token','token inválido','clave sin comprobar','demasiadas peticiones'].includes(motivo))equal(logs[0].user,USER.slice(-4),nombre+': cola del usuario');
});
Deno.test('F6 un gasto que SÍ entra no deja línea de descarte',async()=>{
 const logs=await post(storage(),{fuente:'tr',texto:'Has gastado 37,41 € en COMERCIO SECRETO',titulo:'Trade Republic'});
 equal(logs,[],'sin descarte');
 // Que no sea un 503 mudo: el control positivo tiene que haber guardado la fila de verdad.
 equal([ultima.status,ultima.data.ok,ultima.data.skipped],[200,true,undefined],'guardado');
});
// Cada persona entra con su propia clave: solo cuenta la tabla, no lo que haya en los secretos del servidor.
Deno.test('solo entra una clave registrada, haya lo que haya en los secretos del servidor',async()=>{
 const OTRA='clave-inventada-del-servidor',gasto={fuente:'tr',texto:'Has gastado 37,41 € en COMERCIO SECRETO',titulo:'Trade Republic'};
 Deno.env.set('INGEST_TOKEN',OTRA);Deno.env.set('INGEST_USER_ID',USER);
 try{
  const db=storage(),from=db.from,escrituras:string[]=[];
  db.from=(n:string)=>{const api=from(n);for(const op of ['insert','upsert','update','delete']){const f=api[op];api[op]=(...a:any[])=>{escrituras.push(n+'.'+op);return f(...a);};}return api;};
  const logs=await post(db,gasto,{'x-ingest-token':OTRA});
  equal([ultima.status,ultima.data],[403,{ok:false,error:'token inválido'}],'clave sin registrar');
  equal(escrituras,[],'no escribe nada');
  equal(logs,[{ev:'ingest_descarte',motivo:'token inválido',tokenLength:OTRA.length}],'una línea, sin la clave');
  // Control positivo: con el mismo servidor, la clave registrada sí apunta el gasto.
  equal(await post(db,gasto),[],'sin descarte');
  equal([ultima.status,ultima.data.ok,escrituras.includes('expenses.upsert')],[200,true,true],'la registrada entra');
 }finally{Deno.env.delete('INGEST_TOKEN');Deno.env.delete('INGEST_USER_ID');}
});
// s18 (13/12, AMENAZAS fila 8): cuerpos raros. Android descarta un 4xx y reintenta un 5xx: lo que no puede
// entrar nunca es 400, y todo lo que traiga un gasto legible sigue entrando.
async function crudo(raw:string){
 const db=storage(),from=db.from,filas:any[]=[];
 db.from=(n:string)=>{const api=from(n),up=api.upsert;api.upsert=(f:any)=>{filas.push({...f});return up();};return api;};
 activeDb=db;const logs:string[]=[],warn=console.warn;console.warn=(...a:unknown[])=>{logs.push(a.join(' '));};
 try{const r=await handler(new Request('https://synthetic.invalid/ingest',{method:'POST',headers:{'x-ingest-token':TOKEN},body:raw}));const t=await r.text();return {status:r.status,texto:t,filas,logs};}
 finally{console.warn=warn;}
}
const FRASE='Has gastado 37,41 € en COMERCIO SECRETO';
Deno.test('s18 lo que no es un objeto ni un formulario es 400 con rastro y sin valores',async()=>{
 for(const raw of ['null','5','[]','"x"','{"texto":"'+FRASE,'['.repeat(9000)]){const r=await crudo(raw);equal([r.status,r.filas.length,r.logs.length],[400,0,1],raw.slice(0,20));if(/37,41|SECRETO/.test(r.texto+r.logs))throw Error('filtra el cuerpo');}
});
Deno.test('s18 importe que no cabe en la columna es 400',async()=>{
 for(const n of ['99999999999,00','9'.repeat(400)+',00']){const r=await crudo(JSON.stringify({texto:'Has gastado '+n+' € en BAR'}));equal([r.status,r.filas.length],[400,0],n.slice(0,12));}
});
Deno.test('s18 campos con su propio toString no tumban la función',async()=>{
 const malo={toString:1,valueOf:1};
 equal((await crudo(JSON.stringify({texto:malo}))).status,200,'texto');
 const r=await crudo(JSON.stringify({texto:FRASE,fecha:malo,evento:malo,titulo:malo}));equal([r.status,r.filas[0]?.importe],[200,37.41],'el gasto entra');
 const w=await crudo(JSON.stringify({fuente:'wallet',texto:'5,00 €',titulo:malo}));equal([w.status,w.filas[0]?.comercio],[200,'Desconocido'],'wallet sin nombre');
});
Deno.test('s18 fecha imposible vale como ilegible; la de Android se respeta',async()=>{
 for(const fecha of ['8640000000000000','1765600000','9'.repeat(30),'+200000-01-01T00:00:00Z']){const r=await crudo(JSON.stringify({texto:FRASE,fecha}));equal([r.status,Math.abs(Date.parse(r.filas[0]?.fecha)-Date.now())<60000],[200,true],fecha);}
 equal((await crudo(JSON.stringify({texto:FRASE,fecha:'1765600000000'}))).filas[0].fecha,new Date(1765600000000).toISOString(),'ms');
});
Deno.test('s18 un emoji cortado por el tope no deja medio carácter',async()=>{
 const r=await crudo(JSON.stringify({fuente:'wallet',texto:'5,00 €',titulo:'x'.repeat(119)+'🍕'}));equal([r.status,r.filas[0]?.comercio],[200,'x'.repeat(119)],'comercio');
});
Deno.test('s18 formulario de MacroDroid sigue entrando',async()=>{
 const r=await crudo(new URLSearchParams({texto:FRASE}).toString());equal([r.status,r.filas[0]?.importe],[200,37.41],'form');
});
// s19 (13/12): corte durante la lectura, sin rechazar nada que antes entrase, y excepción sin texto en el log.
async function flujo(trozos:Uint8Array[]){
 let servidos=0;const body=new ReadableStream<Uint8Array>({pull(c){if(servidos>=trozos.length)c.close();else c.enqueue(trozos[servidos++]);}},{highWaterMark:0});
 activeDb=storage();const warn=console.warn;console.warn=()=>{};
 try{const r=await handler(new Request('https://synthetic.invalid/ingest',{method:'POST',headers:{'x-ingest-token':TOKEN},body}));return {status:r.status,data:await r.json(),servidos};}finally{console.warn=warn;}
}
const bytes=(s:string)=>new TextEncoder().encode(s);
Deno.test('s19 un cuerpo enorme sin tamaño anunciado se corta a medias',async()=>{
 const r=await flujo(Array.from({length:200},()=>bytes(' '.repeat(4096))));equal([r.status,r.servidos<20],[413,true],'corte tras '+r.servidos);
});
Deno.test('s19 acentos partidos entre trozos, texto largo con tildes y un byte ilegible siguen entrando',async()=>{
 const b=bytes(JSON.stringify({texto:FRASE+' ñ€',nota:'é'.repeat(12000)}));const r=await flujo(Array.from(b,(_,i)=>i).filter(i=>i%997===0).map(i=>b.slice(i,i+997)));
 equal([r.status,r.data.ok,r.data.skipped],[200,true,undefined],'24 KB en 12.000 letras');
 const q=bytes('{"texto":"'+FRASE+' X"}');q[q.length-3]=0xe9;const m=await flujo([q]);equal([m.status,m.data.ok,m.data.skipped],[200,true,undefined],'Latin-1');
});
Deno.test('s19 una excepción sigue en 500 (Android reintenta) y el log no la cita',async()=>{
 activeDb={from(){throw Error(FRASE+' '+TOKEN);},rpc:()=>Promise.resolve({data:true,error:null})};const l:string[]=[],err=console.error;console.error=(...a:unknown[])=>{l.push(a.join(' '));};
 let r:Response;try{r=await handler(new Request('https://synthetic.invalid/ingest',{method:'POST',headers:{'x-ingest-token':TOKEN},body:'{}'}));}finally{console.error=err;}
 equal([r.status,await r.json()],[500,{ok:false,error:'error'}],'500 cerrado');limpio(l,'excepción');equal([l.length,JSON.parse(l[0]).fn],[1,'ingest'],'queda rastro');
});
