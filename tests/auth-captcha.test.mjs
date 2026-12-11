// #826 fila 14 (10/12/2026): el captcha de altas está PREPARADO pero APAGADO. Sin clave de sitio no se
// carga nada de fuera ni viaja token; con clave, las cuatro llamadas de GoTrue lo llevan.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const core=fs.readFileSync(new URL('../src/modules/00-core.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
assert.match(core,/\n  TURNSTILE_SITE_KEY: "",\n/,'apagado por defecto: la clave de sitio va vacía');
const cut=(ini)=>{const a=core.indexOf(ini),b=core.indexOf('\n}\n',a);assert.ok(a>0&&b>a,ini);return core.slice(a,b+2);};
const src=cut('function conCaptcha(')+cut('function captchaToken(');
let scripts=0;
const document={head:{appendChild(){scripts++;}},body:{appendChild(){}},createElement(){return {style:{}};}};
const {conCaptcha,captchaToken}=new Function('document','window',src+'\nreturn {conCaptcha,captchaToken};')(document,{});
assert.deepEqual(conCaptcha({redirectTo:'x'},'',''),{redirectTo:'x'},'sin clave, opciones intactas');
assert.deepEqual(conCaptcha({},'',"tok"),{},'sin clave, ni un token suelto');
assert.deepEqual(conCaptcha({},'k',''),{},'clave sin token: nada que mandar');
assert.deepEqual(conCaptcha({redirectTo:'x'},'k','tok'),{redirectTo:'x',captchaToken:'tok'},'con clave y token, viaja');
assert.equal(await captchaToken(''),'','sin clave resuelve vacío');
assert.equal(scripts,0,'sin clave no se inyecta el script de Turnstile');
// Las cuatro puertas de GoTrue pasan por conCaptcha (si una se queda fuera, al encender el captcha
// en Supabase esa puerta deja de funcionar para todos).
for(const m of ['signInWithOtp','signInWithPassword','signUp','resetPasswordForEmail']){
  const l=core.split('\n').find(x=>x.includes('sb.auth.'+m+'('));
  assert.ok(l&&/conCaptcha\(/.test(l)&&/captchaToken\(K\)/.test(l),m+' lleva el captcha');
}
console.log('auth-captcha OK');
