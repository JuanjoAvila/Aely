// Alta abierta (08/12/2026): los errores de GoTrue al darse de alta tienen frase propia en es/en/ca,
// no la genérica «No ha salido bien» (alta-prod-error: «Signups not allowed for this instance»).
import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const core=read('src/modules/00-core.js'),i18n=read('src/modules/01-i18n.js');
const a=core.indexOf('function errTxt(e,generica){'),b=core.indexOf('\n}\n',a);
assert.ok(a>0&&b>a,'errTxt encontrada');
const src=core.slice(a,b+2);
const claves={err_signup_off:'',err_ratelimit:'',err_captcha:'',err_generic:'',err_login:'',err_registered:'',err_unconfirmed:'',err_offline:''};
const textos=k=>{const m=[...i18n.matchAll(new RegExp('[ {,]'+k+':"([^"]*)"','g'))].map(x=>x[1]);assert.equal(m.length,3,k+': está en los tres idiomas');return {es:m[0],en:m[1],ca:m[2]};};
const nuevas=['err_signup_off','err_ratelimit','err_captcha'];
for(const k of nuevas){const t=textos(k);for(const l of ['es','en','ca'])assert.ok(t[l]&&t[l].length>5,k+' '+l);assert.notEqual(t.es,t.en,k+': en traducido');}
for(const lang of ['es','en','ca']){
  const LANG={es:{},[lang]:{}};
  for(const k of Object.keys(claves)){LANG.es[k]=textos(k).es;LANG[lang][k]=textos(k)[lang];}
  const errTxt=new Function('LANG','CURLANG','t','mcLogCode','mcSinRed',src+'\nreturn errTxt;')(LANG,lang,k=>LANG[lang][k],()=>'x',()=>false);
  const err=(message,code)=>Object.assign(new Error(message),code?{code}:{});
  const casos=[
    [err('Signups not allowed for this instance','signup_disabled'),'err_signup_off'],
    [err('Signups not allowed for this instance'),'err_signup_off'],
    [err('Email signups are disabled','email_provider_disabled'),'err_signup_off'],
    [err('whatever','signup_disabled'),'err_signup_off'],
    [err('email rate limit exceeded','over_email_send_rate_limit'),'err_ratelimit'],
    [err('Request rate limit reached','over_request_rate_limit'),'err_ratelimit'],
    [err('For security purposes, you can only request this after 42 seconds.'),'err_ratelimit'],
    [err('captcha verification process failed','captcha_failed'),'err_captcha'],
    [err('captcha protection: request disallowed (no captcha response)'),'err_captcha'],
    // El 429 de una Edge Function solo se ve en `context.status`; otro status sigue en la genérica.
    [Object.assign(new Error('Edge Function returned a non-2xx status code'),{context:{status:429}}),'err_ratelimit'],
    [Object.assign(new Error('Edge Function returned a non-2xx status code'),{context:{status:500}}),'err_generic'],
    // Los de antes siguen igual.
    [err('Invalid login credentials'),'err_login'],
    [err('User already registered'),'err_registered'],
    [err('Email not confirmed'),'err_unconfirmed'],
    [err('Failed to fetch'),'err_offline'],
    [err('algo raro'),'err_generic'],
  ];
  for(const [e,k] of casos)assert.equal(errTxt(e),'✕ '+LANG[lang][k],lang+': '+e.message+' -> '+k);
  assert.equal(errTxt('texto suelto'),'✕ '+LANG[lang].err_generic,lang+': string suelto');
  assert.equal(errTxt(null),'✕ '+LANG[lang].err_generic,lang+': null');
}
console.log('errtxt-alta: OK');
