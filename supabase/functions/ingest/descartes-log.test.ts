// F6 (3/12/2026): cada descarte del ingest deja UNA línea JSON en los logs de la función, y esa
// línea no lleva nada de la notificación. Handler real; SDK y almacenamiento sintéticos, sin red.
const runtime=Deno as unknown as Record<string,any>;
let handler:(req:Request)=>Promise<Response>;
let activeDb:any;
runtime.serve=(f:any)=>{handler=f;return {};};
Deno.env.set('INGEST_NATIVE_TWINS','');
Deno.env.set('SUPABASE_URL','https://synthetic.invalid');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY','synthetic');
Deno.env.set('INGEST_TOKEN','');Deno.env.set('INGEST_USER_ID','owner-synthetic');
(globalThis as any).__ingestSyntheticClient=()=>activeDb;
await import('./index.ts');

const USER='00000000-0000-4000-8000-0000000c0de9';
const TOKEN='token-sintetico-secreto';
function storage(opts:any={}){
 const from=(name:string)=>{const q:any={cols:'*'};const api:any={
  select(cols='*'){q.cols=cols;return api;},eq(){return api;},in(){return api;},gte(){return api;},lte(){return api;},lt(){return api;},
  limit(){return api;},range(){return api;},order(){return api;},abortSignal(){return api;},insert(){q.write=true;return api;},upsert(){q.write=true;return api;},update(){return api;},delete(){return api;},
  async maybeSingle(){return name==='ingest_tokens'?{data:opts.noUser?null:{user_id:USER},error:null}:name==='app_state'?{data:{data:{accounts:[],settings:{}}},error:null}:{data:null,error:null};},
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
 if(motivo==='tope diario')equal([ultima.status,ultima.data.error],[429,'tope diario'],nombre+': 429 claro');
 // Con usuario resuelto, la cola del id basta para correlacionar con app_events sin exponerlo.
 if(!['sin token','token inválido','demasiadas peticiones'].includes(motivo))equal(logs[0].user,USER.slice(-4),nombre+': cola del usuario');
});
Deno.test('F6 un gasto que SÍ entra no deja línea de descarte',async()=>{
 const logs=await post(storage(),{fuente:'tr',texto:'Has gastado 37,41 € en COMERCIO SECRETO',titulo:'Trade Republic'});
 equal(logs,[],'sin descarte');
 // Que no sea un 503 mudo: el control positivo tiene que haber guardado la fila de verdad.
 equal([ultima.status,ultima.data.ok,ultima.data.skipped],[200,true,undefined],'guardado');
});
