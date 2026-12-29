import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const read = file => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const core = read("src/modules/00-core.js");
const main = read("src/modules/11-app-main.js");
const ui = read("src/modules/02-ui-shared.js"), informe = read("src/lazy/informe.js");
const components = read("src/modules/10-app-components.js");
const ios = "ios/App/App/";
const pbx = read("ios/App/App.xcodeproj/project.pbxproj");
const plist = read(ios + "Info.plist");
const source = read("src/shell.html").replace("<!--MC_APP_SCRIPT-->", () =>
  JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n"));
function slice(src, start, end) {
  const i = src.indexOf(start), j = src.indexOf(end, i + start.length);
  assert.ok(i >= 0 && j > i, start);
  return src.slice(i, j);
}
const methods = ["bioAvailable","bioVerify","ensureNotifPerm","showNotification","consumeGoto","setAlertData","saveToDownloads"];
const java = read("android/app/src/main/java/com/micartera/app/MiCarteraPlugin.java");
const android = Array.from(java.matchAll(/public void (\w+)\(PluginCall call\)/g), m => m[1]);
function env(platform) {
  const calls = [], values = new Map(), listeners = {}, events={};
  const nat = Object.fromEntries((platform === "ios" ? methods : android).map(name =>
    [name, async options => { calls.push([name, options]); return { available:true, ok:true, fired:[] }; }]));
  nat.addListener = (name, fn) => {
    listeners[name] = fn;
    return {remove(){ delete listeners[name]; }};
  };
  nat.removeAllListeners = () => {};
  const ctx = vm.createContext({ calls, listeners, events, nat:platform === "web" ? null : nat,
    document:{visibilityState:"visible",addEventListener:(k,fn)=>{events[k]=fn;},removeEventListener(k,fn){if(events[k]===fn)delete events[k];}},
    store:{get:k=>values.get(k), set:(k,v)=>values.set(k,v)}, navigator:{}, location:{protocol:"https:"},
    window:{ Capacitor:{ getPlatform:()=>platform, isNativePlatform:()=>platform!=="web",
      Plugins:platform==="web"?{}:{MiCartera:nat} } }, uid:"test", useEffect:fn=>{const off=fn();if(off)ctx.cleanup=off;} });
  vm.runInContext(slice(core,"var _mcIOS=null;","try{ if(mcIsIOS())")+
    slice(core, "function natPlugin()", "/* UNA SOLA AUTORIZACIÓN") + "\nthis.bio=bio;",ctx);
  vm.runInContext(slice(core,"function mcLocalEsDeDatos(","/* Lo último que este móvil"),ctx);
  ctx.mcDataUidDe=u=>u;
  ctx.mcSandbox=()=>false;
  return ctx;
}
for (const platform of ["ios","android","web"]) {
  const ctx = env(platform);
  ctx.navigator.userAgent="iPhone";
  assert.equal(ctx.mcIsIOS(),true,"el navegador del iPhone también usa los ajustes visuales de iOS");
  assert.equal(ctx.bio.nativeIOS(),platform==="ios","el navegador y el puente Android conservan sus rutas");
  assert.equal(ctx.natPlugin(),ctx.nat);
  assert.equal(ctx.bio.supported(),platform!=="web");
  if (ctx.nat) {
    assert.equal(typeof ctx.nat.installApk,platform==="ios"?"undefined":"function");
    await ctx.bio.enable();
    ctx.nat.bioVerify = async () => { throw Error("cancel"); };
    await assert.rejects(ctx.bio.unlock(), /cancel/);
    ctx.nat.bioAvailable = async () => ({available:false});
    await assert.rejects(ctx.bio.enable(), platform==="ios"?/ios_bio_need/:/au_bio_need/);
    if(platform==="ios"){
      delete ctx.window.Capacitor.Plugins.MiCartera;
      await assert.rejects(ctx.bio.unlock(),/lk_failed/);
      ctx.window.Capacitor.Plugins.MiCartera=ctx.nat;
    }
    vm.runInContext(slice(main,"// APK alpha22: noti","// PUNTO 5 ·"),ctx);
    assert.equal(typeof ctx.listeners.bankNotif,"function");
    ctx.cleanup();
    await Promise.resolve();
    assert.equal(ctx.listeners.bankNotif, undefined);
  }
}
{
  const c=env("web");
  delete c.window.Capacitor;
  c.navigator.platform="MacIntel";
  c.navigator.maxTouchPoints=5;
  assert.ok(c.mcIsIOS());
  assert.equal(c.bio.nativeIOS(),false,"Safari en iPad no es el puente nativo");
  assert.equal(c.natPlugin(),null);
}
function inTarget(file, phase, target="App") {
  const obj = id => slice(pbx, pbx.split("\n").find(l=>l.startsWith("\t\t"+id+" ") && l.includes(" = {")), "\n\t\t};");
  const block = id => obj(id).split(" = {")[0];
  const targetId = pbx.match(new RegExp("(\\w{24}) /\\* "+target+" \\*/ = \\{\\s+isa = PBXNativeTarget"))?.[1];
  assert.ok(targetId, target);
  const phaseId = obj(targetId).match(new RegExp("(\\w{24}) /\\* "+phase+" \\*/,"))?.[1];
  assert.ok(phaseId,phase);
  const buildId = obj(phaseId).split("\n").find(l=>l.includes("/* "+file+" in "+phase+" */,"))?.trim().split(" ")[0];
  assert.ok(buildId,file);
  const ref = pbx.split("\n").find(l=>l.startsWith("\t\t"+buildId+" ") && l.includes("PBXBuildFile"))?.match(/fileRef = (\w+)/)?.[1];
  assert.ok(ref && block(ref).endsWith("/* "+file+" */"), file);
}
for (const f of readdirSync(ios).filter(f=>f.endsWith(".swift"))) inTarget(f,"Sources");
const swift = read(ios+"MiCarteraPlugin.swift");
assert.deepEqual(Array.from(swift.matchAll(/CAPPluginMethod\(name: "(\w+)"/g),m=>m[1]),methods);
for (const method of methods) assert.ok(swift.includes("@objc func "+method+"("));
assert.match(read(ios+"Base.lproj/Main.storyboard"),/customClass="FuvyViewController" customModule="App"/);
assert.ok(swift.includes("let plugin = MiCarteraPlugin()") && swift.includes("bridge?.registerPluginInstance(plugin)"));

assert.match(plist, /<key>NSFaceIDUsageDescription<\/key>\s*<string>[^<]+/);
inTarget("InfoPlist.strings","Resources");
for (const lang of ["es","en","ca"]) {
  const name = lang+".lproj/InfoPlist.strings";
  const file=pbx.split("\n").find(l=>l.includes("path = "+name+";"))?.trim().split(" ")[0];
  const variant=slice(pbx,"/* InfoPlist.strings */ = {\n\t\t\tisa = PBXVariantGroup;", "\n\t\t};");
  assert.ok(file && variant.includes(file+" /* "+lang+" */,"));
  assert.ok(slice(pbx,"knownRegions = (",");").includes("\n\t\t\t\t"+lang+","));
  assert.match(read(ios+name),/NSFaceIDUsageDescription.*Face ID/);
}
assert.equal(swift.match(/LAContext\(\)/g).length,2);
assert.equal(swift.match(/\.deviceOwnerAuthentication\b/g).length,2);

// Si se toca Desbloquear antes del intento automático, cancelar ha de dejar
// el candado puesto hasta un nuevo toque, incluso con dos pulsaciones seguidas.
{
  const c=env("ios"), timers=new Set(), buttons=[];
  let attempts=0, unlocked=0;
  await c.bio.enable();
  c.nat.bioVerify=async()=>{attempts++;throw new Error("cancel");};
  Object.assign(c,{t:k=>k,useState:v=>[v,()=>{}],useRef:v=>({current:v}),
    setTimeout:fn=>{timers.add(fn);return fn;},clearTimeout:fn=>timers.delete(fn),
    React:{createElement:(tag,props)=>{if(tag==="button")buttons.push(props.onClick);}}});
  vm.runInContext(slice(components,"function LockScreen(","/* Panel de cuenta:"),c);
  c.LockScreen({onUnlock:()=>unlocked++});
  assert.equal(buttons.length,1,"sin salida que quite el bloqueo");
  buttons[0]();
  buttons[0]();
  await new Promise(resolve=>setImmediate(resolve));
  for(const fire of [...timers]) fire();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(attempts,1,"un diálogo por intento");
  assert.equal(unlocked,0);
  c.nat.bioVerify=async()=>({ok:false});
  await assert.rejects(c.bio.unlock(),/lk_failed/);
  c.bio.disable();
  await assert.rejects(c.bio.enable(),/lk_failed/);
  assert.equal(c.bio.enabled(),false);
  c.nat.bioVerify=async()=>({ok:true});
  await c.bio.enable();
  buttons[0]();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(unlocked,1);
  c.cleanup();
}

// Quitarle el código al iPhone con el bloqueo puesto: el sistema ya no puede preguntar y rechaza al
// momento. «Inténtalo de nuevo» no llevaba a ninguna parte (22/12/2026): se dice qué falta. El bloqueo
// sigue puesto, sin salida que lo quite; y si el fallo es otro, el texto no cambia.
for (const [caso,platform,disponible,texto] of [
  ["sin código","ios",async()=>({available:false}),"ios_lk_nocode"],
  ["con código, cancelado","ios",async()=>({available:true}),"lk_failed"],
  ["sin respuesta del sistema","ios",async()=>{throw new Error("x");},"lk_failed"],
  ["Android","android",async()=>({available:false}),"lk_failed"],
]) {
  const c=env(platform), celdas=[];
  let n=0, textos=[], botones=[], consultas=0, abierto=0;
  const espera=()=>new Promise(resolve=>setImmediate(resolve));
  const pinta=()=>{ n=0; textos=[]; botones=[]; c.LockScreen({onUnlock:()=>abierto++}); };
  await c.bio.enable();
  c.nat.bioAvailable=()=>{consultas++;return disponible();};
  c.nat.bioVerify=async()=>{throw new Error("no");};
  Object.assign(c,{t:k=>k,setTimeout:()=>0,clearTimeout(){},
    useState:v=>{const i=n++;if(!(i in celdas))celdas[i]=v;return [celdas[i],x=>{celdas[i]=x;}];},
    useRef:v=>{const i=n++;return celdas[i]||(celdas[i]={current:v});},
    React:{createElement:(tag,props,...hijos)=>{
      if(tag==="button")botones.push(props.onClick);else textos.push(...hijos.filter(h=>typeof h==="string"));}}});
  vm.runInContext(slice(components,"function LockScreen(","/* Panel de cuenta:"),c);
  pinta();
  assert.ok(textos.includes("lk_unlock"),caso);
  botones[0](); await espera(); pinta();
  assert.ok(textos.includes(texto),caso+": "+textos);
  assert.equal(botones.length,platform==="ios"?1:2,caso+": los botones de siempre");
  assert.equal(consultas,platform==="ios"?1:0,caso);
  assert.equal(abierto,0,caso+": el bloqueo sigue puesto");
  assert.equal(c.bio.enabled(),true,caso);
  if(texto==="ios_lk_nocode"){
    // Otro toque borra el aviso, y una consulta que llega tarde no lo repone con el sistema ya preguntando.
    let llega; c.nat.bioAvailable=()=>new Promise(r=>{llega=r;});
    botones[0](); await espera();
    let acaba; c.nat.bioVerify=()=>new Promise(r=>{acaba=r;});
    botones[0](); llega({available:false}); await espera(); pinta();
    assert.ok(textos.includes("lk_unlock"),"con otro intento en marcha: "+textos);
    // Con el código ya puesto se entra como siempre.
    acaba({ok:true}); await espera();
    assert.equal(abierto,1);
  }
}

const owner=slice(main,"const alertOwner=useRef","// Calendario de cargos del mes");
for (const platform of ["ios","android","web"]) {
  const ctx=env(platform);
  vm.runInContext(slice(main,"// App Android: pide el permiso","// Telemetría solo-admin"),ctx);
  assert.equal(ctx.calls.some(([m])=>m==="ensureNotifPerm"),platform==="android",platform+" permiso en frío");
  const now=new Date(2026,11,15,8);
  Object.assign(ctx,{
    Date:class extends Date { constructor(...a){super(...(a.length?a:[now.getTime()]));} },
    state:{onboarded:true,fixed:[{id:"a",day:16,name:"A"},{id:"b",day:1,name:"B"}]}, locked:false,showAuth:false,
    totals:{curYear:2026,curMonth:12,today:15}, useMemo:fn=>fn(), receiptEveProducer:()=>()=>({body:"saldo"}),
    localStorage:{getItem:()=>null,setItem(){}}, occursIn:()=>true,fixedSinCobroIn:()=>false,isPaidIn:()=>false,
    fixedPagadoFuera:()=>false,cobradoAdelantado:()=>false,accOf:()=>"",dayIn:e=>e.day,occAmountIn:()=>12,
    calendarDay:"",CURLANG:"ca",DISP:{},mcSandbox:()=>false,eur:String,t:k=>"ca."+k,tf:k=>"ca."+k
  });
  const ref={current:null};
  ctx.useRef=()=>ref;
  vm.runInContext("{"+owner+"}",ctx);
  assert.equal(ctx.calls.filter(([m])=>m==="setAlertData").length,0);
  const calendar=slice(main,"const alertCalendar=useMemo","// Avisos de presupuesto");
  const render=()=>vm.runInContext("{"+owner+calendar+"}",ctx);
  render();
  await new Promise(resolve=>setImmediate(resolve));
  const sets=ctx.calls.filter(([m])=>m==="setAlertData");
  assert.equal(sets.length,platform==="ios"?1:platform==="android"?2:0);
  assert.equal(ctx.calls.some(([m])=>m==="showNotification"),platform==="android");
  if(platform==="ios"){
    const cal=sets[0][1];
    assert.equal(cal.charges[0].generic.body,"ca.rc_body_tmrw");
    assert.ok(cal.charges.some(c=>c.ym==="2027-01"&&c.day===1));
    ctx.document.visibilityState="hidden";
    ctx.events.visibilitychange?.();
    assert.equal(ctx.calls.filter(([m])=>m==="setAlertData").length,1);
    ctx.document.visibilityState="visible";
    ctx.events.visibilitychange?.();
    assert.equal(ctx.calls.filter(([m])=>m==="setAlertData").length,2,"reintento al volver de conceder permiso en Ajustes");
    const cleanup=ctx.cleanup;
    cleanup();
    assert.equal(ctx.events.visibilitychange,undefined);
    ctx.calls.length=0;
    for (const block of [{locked:true},{showAuth:true},{_historyOwner:"other"}]) {
      ctx.locked=!!block.locked;
      ctx.showAuth=!!block.showAuth;
      ctx.state._historyOwner=block._historyOwner;
      render();
      assert.equal(ctx.calls.filter(([m,c])=>m==="setAlertData"&&c.charges.length).length,0,"aviso antes de entrar en la cartera correcta");
    }
    ctx.mcDataUidDe=()=>"other";
    render();
    assert.ok(ctx.calls.some(([m,c])=>m==="setAlertData"&&c.charges.length),"titular de datos compartidos");
    ctx.cleanup();
    const seals=[];
    ctx.localStorage.setItem=k=>seals.push(k);
    ctx.nat.setAlertData=async()=>({fired:[]});
    render();
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(seals,[],"sin permiso no hay sello ni reenvío desde JS");
    ctx.cleanup();
    ctx.nat.setAlertData=async()=>({fired:["a"]});
    render();
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(seals,["_rc1_a_2026-12"],"solo el mes que devuelve el puente");
    ctx.cleanup();
    let done;
    ctx.nat.setAlertData=()=>new Promise(resolve=>{done=resolve;});
    render();
    ctx.cleanup();
    done({fired:["b"]});
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(seals,["_rc1_a_2026-12"],"respuesta de una sesión anterior");
    assert.ok(!ctx.calls.some(([m])=>m==="showNotification"));
    ctx.nat.setAlertData=async options=>{ctx.calls.push(["setAlertData",options]);return {fired:[]};};
    ctx.uid=null;
    ctx.calls.length=0;
    vm.runInContext("{"+owner+"}",ctx);
    assert.ok(ctx.calls.some(([m,c])=>m==="setAlertData"&&c.signedOut&&c.charges.length===0));
    render();
    assert.ok(!ctx.calls.some(([m,c])=>m==="setAlertData"&&c.charges.length));
  }else assert.equal(ctx.events.visibilitychange,undefined);
}

// Con los cálculos de recibos reales. Si el día 30 se cierra la app, el día 1
// también tiene que saltar la víspera de lo que vence el 2 del siguiente mes.
{
  const c=loadPureLogic(source), now=new Date(2026,11,30,8).getTime();
  c.Date=class extends Date { constructor(...a){super(...(a.length?a:[now]));} static now(){return now;} };
  c.window.Capacitor=env("ios").window.Capacitor;
  const marks=new Set(["_rc1_repeat_2026-12"]);
  c.localStorage={getItem:k=>marks.has(k)?"1":null};
  const calendar=vm.runInNewContext("(function(state,totals,calendarDay){"+
    slice(main,"const alertCalendar=useMemo","const alertCalendarOf=")+"return alertCalendar;})",c);
  const bill=(id,day,extra)=>({id,day,amount:12.34,freq:"mes",account:"a",name:"Test "+id,...extra});
  const state={onboarded:true,fixed:[bill("repeat",31),bill("next","2"),bill("paid",1,{paidYm:2027*12+1})],
    debts:[{id:"d",name:"Test",day:2,monthly:25,value:2400,account:"a"}],
    accounts:[],expenses:[],bankTx:[],oneoffs:[],flows:[],deleted:[],obAccounts:[],settings:{}};
  const rows=()=>calendar(state,{curYear:2026,curMonth:12,today:30},"2026-12-30").charges;
  const charges=rows(), jan=id=>charges.find(r=>r.id===id&&r.ym==="2027-01");
  assert.equal(jan("next")?.day,2,"día 2 y fecha numérica en el puente");
  assert.equal(jan("debt_d")?.day,2,"cuota de enero");
  assert.equal(jan("paid"),undefined);
  assert.equal(jan("repeat")?.sent,false);
  assert.equal(charges.find(r=>r.id==="repeat"&&r.ym==="2026-12")?.sent,true);
  assert.ok(charges.every(r=>!r.eve&&r.generic?.title&&r.generic.body&&!/saldo|balance/i.test(r.generic.body)));
  state.fixed=[bill("next",3,{amount:15.85})];
  state.debts=[];
  const edited=rows();
  assert.equal(edited.length,1);
  assert.equal(edited[0].day,3);
  assert.match(edited[0].generic.body,/15[.,]85/);
  vm.runInNewContext("DISP.oculto=true",c);
  const hidden=rows()[0].generic.body;
  assert.match(hidden,/••••/);
  assert.doesNotMatch(hidden,/15[.,]85/);
  state.fixed=[];
  assert.equal(rows().length,0);
}

inTarget("ReceiptTests.swift","Sources","ReceiptTests");
inTarget("ReceiptPlan.swift","Sources","ReceiptTests");
// La cola la prueba XCTest; aquí, que el plugin la use y que el cierre repetido corte lo primero:
// si responde o avanza antes de la guarda, la segunda exportación se pierde sin contestar.
inTarget("ExportQueue.swift","Sources","ReceiptTests");
assert.match(swift,/var exports = ExportQueue<CAPPluginCall>\(\)/);
assert.match(swift,/let closing = SingleClose\(\)\n\s+sheet\.completionWithItemsHandler = [^\n]+ in\n(?:\s+\/\/[^\n]*\n)*\s+guard closing\.begin\(\) else \{ return \}\n/);
assert.match(read(ios+"ExportQueue.swift"),/guard !items\.isEmpty else \{ return false \}\n\s+items\.removeFirst\(\)/);
const workflow=read(".github/workflows/ios-build.yml");
{
  // `cap sync` escribe el Podfile para los pods del lock: con otra versión, el runner mezcla dos Capacitor.
  const {packages}=JSON.parse(read("package-lock.json"));
  const version=packages["node_modules/@capacitor/ios"].version;
  for(const name of ["core","android"])
    assert.equal(packages["node_modules/@capacitor/"+name].version,version,"@capacitor/"+name+" distinto de @capacitor/ios");
  for(const [file,text] of [["ios-build.yml",workflow],["NATIVO.md",read("docs/ios/NATIVO.md")]]){
    const syncs=text.split("\n").filter(line=>/\bcap sync\b/.test(line)&&/\bnpx\b/.test(line));
    assert.ok(syncs.length,file+" sin cap sync");
    for(const line of syncs)
      assert.equal(line.match(/@capacitor\/cli@(\S+) cap sync ios/)?.[1],version,file+": cap sync con otra versión que @capacitor/ios");
  }
}
const ci=slice(workflow,"- name: XCTest","- name: Comprimir App.app");
assert.ok(ci.includes("xcodebuild test -workspace ios/App/App.xcworkspace -scheme ReceiptTests"));
const scheme=read("ios/App/App.xcodeproj/xcshareddata/xcschemes/ReceiptTests.xcscheme");
const target=pbx.match(/(\w{24}) \/\* ReceiptTests \*\/ = \{\s+isa = PBXNativeTarget/)[1];
assert.ok(scheme.includes('buildForTesting="YES"')&&scheme.includes('skipped="NO"'));
assert.deepEqual(Array.from(scheme.matchAll(/BlueprintIdentifier="(\w+)"/g),m=>m[1]),[target,target]);
// Verificar los dos fragmentos Node del paso de CI sin simular que corre Xcode.
const scripts=Array.from(ci.matchAll(/node -e '([^']+)'/g),m=>m[1]);
assert.equal(scripts.length,2,"elegir un runtime compatible y comprobar que XCTest ejecutó casos");
function checkCi(script,input){
  let output;
  vm.runInNewContext(script,{require:k=>{assert.equal(k,"node:fs");return {readFileSync:()=>JSON.stringify(input)};},
    process:{argv:["node","26.2"]},console:{log:v=>{output=v;}}});
  return output;
}
const simulator=(v,name)=>({udid:v,name:name||"iPad (test)"});
const devices={"sim.iOS-26-1":[simulator("old")],"sim.iOS-26-3":[simulator("newer")],
  "sim.iOS-26-2":[simulator("phone","iPhone")],"sim.tvOS-26-2":[simulator("tv")]};
assert.equal(checkCi(scripts[0],{devices}),"old");
devices["sim.iOS-26-2"].push(simulator("same"));
assert.equal(checkCi(scripts[0],{devices}),"same");
assert.throws(()=>checkCi(scripts[0],{devices:{}}));
for(const [totalTestCount,passedTests] of [[0,0],[2,1]])
  assert.throws(()=>checkCi(scripts[1],{totalTestCount,passedTests}));
checkCi(scripts[1],{totalTestCount:11,passedTests:11});

for(const platform of ["ios","android","web"]){
  const ctx=env(platform), messages=[];
  let downloads=0;
  Object.assign(ctx,{Blob,URL,setTimeout,t:k=>k,errTxt:()=>"error",
    document:{body:{appendChild(){}},createElement:()=>({click(){downloads++;},remove(){}})},
    FileReader:class { readAsDataURL(){this.result="data:;base64,YQ==";this.onload();} }});
  vm.runInContext(informe.slice(informe.indexOf("function saveMonthReport("))+slice(ui,"function mcDownloadJsonFile(","/* ==="),ctx);
  const run=async()=>{
    ctx.saveMonthReport(new Blob(["a"]),"r.png",m=>messages.push(m));
    ctx.mcDownloadJsonFile("{}","r.json",m=>messages.push(m));
    await new Promise(resolve=>setImmediate(resolve));
  };
  if(platform==="ios"){
    const save=ctx.nat.saveToDownloads;
    ctx.nat.saveToDownloads=async()=>({ok:false,cancelled:true});
    await run();
    assert.deepEqual(messages,[],"cancelación");
    ctx.nat.saveToDownloads=async()=>{throw new Error("failed");};
    await run();
    assert.deepEqual(messages.splice(0),["ios_share_error","ios_share_error"]);
    delete ctx.window.Capacitor.Plugins.MiCartera;
    await run();
    assert.deepEqual(messages.splice(0),["ios_share_error","ios_share_error"],"no fingir Descargas en iOS si faltase el puente");
    ctx.window.Capacitor.Plugins.MiCartera=ctx.nat;
    ctx.nat.saveToDownloads=save;
  }
  await run();
  assert.equal(downloads,platform==="web"?2:0);
  assert.equal(ctx.calls.filter(([m])=>m==="ensureNotifPerm").length,platform==="android"?2:0);
  assert.deepEqual(messages,platform==="ios"?["ios_shared","ios_shared"]:["rp_saved","st_export_data_done"]);
  if(ctx.nat) assert.deepEqual(ctx.calls.filter(([m])=>m==="saveToDownloads").map(([,p])=>p.mime),["image/png","application/json"]);
}

const haptics=read(ios+"AelyHapticsPlugin.swift");
for(const token of ["supportsHaptics","stoppedHandler","resetHandler","didBecomeActiveNotification","#if DEBUG","let debug = false", "timings", "amplitudes"]) assert.ok(haptics.includes(token));
assert.ok(swift.includes("registerPluginInstance(AelyHapticsPlugin())"));
assert.deepEqual(Array.from(haptics.matchAll(/CAPPluginMethod\(name: "(\w+)"/g),m=>m[1]),["edge","fill","info"]);
const activation=haptics.match(/selector: #selector\((\w+)\(_:\)\),\s+name: UIApplication\.didBecomeActiveNotification/);
assert.ok(activation,"el selector de vuelta a primer plano debe aceptar una notificación");
assert.ok(haptics.includes("func "+activation[1]+"(_ notification: Notification)"));
inTarget("HapticPlan.swift","Sources","ReceiptTests");
assert.ok(haptics.includes("HapticPlan.usage("));

// La página de retorno es la publicada en el árbol local, sin navegador ni conexión al banco.
const bankBack=slice(read("public/back.html"),"<script>","</script>").slice("<script>".length);
const synthetic="x".repeat(43);
for(const [search,query] of [["?ok=1","?ok=1"],["?confirm="+synthetic,"?msg=confirm%3A"+synthetic],
    ["?confirm=x","?msg=error"],["?msg=caducado","?msg=caducado"],["?msg=texto","?msg=error"]]){
  let link,clean;
  const location={pathname:"/back.html",search};
  vm.runInNewContext(bankBack,{URLSearchParams,location,setTimeout:fn=>fn(),
    history:{replaceState:(_a,_b,path)=>{clean=path;}},
    document:{getElementById:()=>({setAttribute:(key,value)=>{if(key==="href")link=value;}})}});
  assert.equal(link,"micartera://bank"+query);
  assert.equal(location.href,link);
  if(query.includes("confirm"))assert.equal(clean,"/back.html");
}

// El montaje puede preceder a la entrega de Safari, o la URL puede llegar con la app cerrada.
const gotoEffect=slice(core,"function obConfirmedHash(","function obConfirmedPack(")+
  slice(core,"const BANK_VUELTA_KEY=","/* En la APK la vuelta")+
  slice(core,"function bankConfirmToken(","function bankConnectOnce(")+
  'bankVueltaAbre("test", Date.now());\n'+slice(main,"const conTitular=function(fn)","// Copia de seguridad diaria");
for (const platform of ["ios","android","web"]) {
  const ctx=env(platform), values=new Map(), actions=[], toasts=[];
  let visible, pending="bank|ok";
  Object.assign(ctx,{
    document:{visibilityState:"visible",addEventListener:(k,fn)=>{visible=fn;},removeEventListener(){visible=null;}},
    localStorage:{setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k),removeItem:k=>values.delete(k)},
    cloud:{session:async()=>({user:{id:"test"}}),bankConfirm:async tok=>{actions.push(tok);return true;},logEvent(){}},
    sessionRef:{current:null},bancoConectado:()=>actions.push("ok"),showToast:m=>toasts.push(m),falloBanco:m=>toasts.push(m),t:k=>k,
    bankCanjeFalloDeRed:()=>false
  });
  if(ctx.nat) ctx.nat.consumeGoto=async()=>{const result={goto:pending}; pending=null;return result;};
  vm.runInContext(gotoEffect,ctx);
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  await settle();
  if(platform==="web"){assert.equal(visible,undefined);continue;}
  assert.deepEqual(actions,["ok"]);
  visible();
  await settle();
  const token="x".repeat(43);
  pending="bank|error|confirm:"+token;
  if(platform==="ios") ctx.listeners.gotoReady?.();
  else {assert.equal(ctx.listeners.gotoReady,undefined);visible();}
  await settle();
  assert.deepEqual(actions,["ok",token,"ok"],platform+" vuelta tardía");
  for(const g of ["bank|ok","bank|error|confirm:"+token]){
    pending=g; visible(); await settle();
  }
  assert.equal(actions.length,3,"sin marca");
  // La vuelta del banco puede llegar dos veces: `back.html` abre la app solo y deja además un botón.
  // Con el banco recién conectado, la repetida no es un error; un token ajeno lo sigue siendo.
  assert.deepEqual(toasts,[],platform+": la vuelta repetida no da falsa alarma");
  const back=async letter=>{ pending="bank|error|confirm:"+letter.repeat(43); visible(); await settle(); };
  await back("y");
  assert.deepEqual([toasts.join(),actions.length],["⚠ bank_err_state",3],"otro token sin marca");
  // Repetida con la primera aún en el aire: una sola llamada. Si el servidor la rechaza, se puede reintentar.
  let answer;
  ctx.cloud.bankConfirm=tok=>{actions.push(tok);return new Promise(resolve=>{answer=resolve;});};
  vm.runInContext('bankVueltaAbre("test", Date.now())',ctx);
  actions.length=toasts.length=0;
  await back("z"); await back("z");
  assert.equal(actions.length,1,platform+": la misma vuelta no gasta el token dos veces");
  answer(null); await settle();
  assert.deepEqual(toasts,["⚠ bank_error"]);
  await back("z"); answer(true); await settle(); await back("z");
  assert.deepEqual(actions,["z","z","ok"].map(a=>a==="ok"?a:a.repeat(43)),"tras un rechazo se reintenta");
  assert.equal(toasts.length,1);
  assert.ok(![...values.values()].some(v=>/[xyz]{43}/.test(v)),"el token no se guarda");
  const focuses=[];
  Object.assign(ctx,{stateRef:{current:{}},tabOrderOf:()=>["plan"],setTab(){},setPlanGoto:g=>focuses.push(g)});
  pending="recibo|r";
  visible();
  await settle();
  assert.equal(focuses[0].reciboId,platform==="ios"?"fixed_r":"r","al tocar el aviso se selecciona el recibo");
  assert.equal(focuses.length,1);
  ctx.cleanup();
  await settle();
  assert.equal(ctx.listeners.gotoReady,undefined);
}
for(const account of ["test","other",null]){
  const ctx=env("ios"), values=new Map(), actions=[], tabs=[], routes=[];
  let session, pending="bank|error|confirm:"+synthetic;
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  ctx.nat.consumeGoto=async()=>{const result=pending?{goto:pending}:{};pending=null;return result;};
  Object.assign(ctx,{
    localStorage:{setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k),removeItem:k=>values.delete(k)},
    cloud:{session:()=>new Promise(resolve=>{session=resolve;}),
      bankConfirm:async tok=>{actions.push(tok);return true;}},
    sessionRef:{current:null},bancoConectado:()=>actions.push("ok"),showToast:()=>{},falloBanco:()=>{},t:k=>k,
    stateRef:{current:{}},tabOrderOf:()=>["cartera","plan"],setTab:i=>tabs.push(i),setPlanGoto:g=>routes.push(g)
  });
  vm.runInContext(gotoEffect,ctx);
  ctx.events.visibilitychange();
  ctx.listeners.gotoReady();
  await settle();
  assert.deepEqual(actions,[],"no canjear hasta conocer la cuenta");
  session(account?{user:{id:account}}:null);
  await settle();
  assert.deepEqual(actions,account==="test"?[synthetic,"ok"]:[],"confirmación en frío una sola vez y con titular");
  if(account==="test"){
    for(const target of ["recibo|r","recibo|debt_d"]){
      pending=target;
      ctx.listeners.gotoReady();
      ctx.events.visibilitychange();
      await settle();
    }
    assert.deepEqual(tabs,[1,1]);
    // PlanRecibos busca el id de su propia fila, no el del calendario nativo.
    const book={fixed:[{id:"r",name:"Test",day:31,amount:12.34,freq:"mes",account:"a"}],
      accounts:[],debts:[],expenses:[],bankTx:[],oneoffs:[],flows:[],deleted:[],obAccounts:[],settings:{}};
    const pack=loadPureLogic(source).planChargesMonth(book,12,2026,30);
    assert.equal(pack.pendingBills[0].id,"fixed_r");
    assert.deepEqual(routes.map(r=>[r.id,r.reciboId||r.debtId]),[["recibos",pack.pendingBills[0].id],["deudas","d"]]);
  }
  ctx.cleanup();
}
inTarget("BankReturn.swift","Sources","ReceiptTests");
assert.ok(swift.includes("call.resolve([:])"),"consumeGoto sin destino devuelve un objeto vacío como en Java");
assert.ok(swift.includes("PendingDestinations()")&&swift.includes('notifyListeners("gotoReady", data: [:], retainUntilConsumed: true)'));
assert.ok(read(ios+"AppDelegate.swift").includes("bankReturn(url)"));
assert.match(plist, /CFBundleURLTypes[\s\S]+CFBundleURLSchemes[\s\S]+<string>micartera<\/string>/);

for(const platform of ["ios","android","web"]){
  const ctx=env(platform),rows=[];
  Object.assign(ctx,{_mcNative:platform!=="web",CONFIG:{APP_VERSION:"test",SENTRY_DSN:"test"},
    mcLogEvent:()=>({message:"test"}),mcLogText:String,mcSesionRow:()=>({}),mcBetaLog:()=>({}),
    mcLogCode:()=>"",sb:{auth:{getSession:async()=>({data:{session:{user:{id:"test"}}}})},
      from:()=>({insert:async row=>{rows.push(...[row].flat());return {};}})},
    Sentry:{init:options=>{ctx.init=options;}}});
  vm.runInContext("this.events={"+slice(core,"async logEvent(kind,","/* MÉTRICAS DE USO")+
    slice(core,"async feedback(text)","// Panel del admin:") + "};",ctx);
  await ctx.events.logEvent("error","test");
  await ctx.events.logSesion("test",[{}]);
  await ctx.events.feedback("test");
  await ctx.events.betaReport({});
  assert.deepEqual(rows.map(r=>r.platform),Array(4).fill(platform));
  vm.runInContext(slice(core,"function mcSentryEvent(","var _mcSentryReady")+
    slice(core,"var _mcSentryReady","/* ---------- Categorías"),ctx);
  ctx.mcInitSentry();
  assert.equal(ctx.init.environment,platform);
  assert.equal(ctx.mcSentryEvent({}).environment,platform);
}

// En la ficha sin puente de Trade Republic la ayuda depende de la plataforma.
const trSource=slice(read("src/lazy/brokers.js"),"const cap=!bridge&&","// Vive dentro de la ficha de Trade Republic");
for(const platform of ["ios","android","web","sin navegador"]){
  const ctx=env(platform==="sin navegador"?"web":platform);
  if(platform==="sin navegador") delete ctx.window;
  Object.assign(ctx,{bridge:null,t:k=>k,React:{createElement:(_tag,_opts,text)=>text}});
  const key=vm.runInContext(trSource+"body",ctx);
  assert.equal(key,platform==="ios"?"ios_tr_unavailable":"tr_web_only");
}

// Novedades comparte el histórico con Android. Probar lo que genera el componente
// en los tres idiomas, incluidos los textos históricos que no mencionan una APK.
const newsSource=slice(components,"function mcIsNewer(","/* IDENTIDAD DE UNA TANDA")+slice(components,"function rnT(","var RELEASE_NOTES_MAX=")+
  slice(components,"function WhatsNew(","/* Conversor de monedas:");
const notes=JSON.parse(read("src/data/release-notes.json"));
for(const platform of ["ios","android","web"]){
  const ctx=env(platform);
  Object.assign(ctx,{RELEASE_NOTES_MAX:20,CONFIG:{APP_VERSION:"test"},t:k=>k,tf:k=>k,
    mcVerBase:v=>v,useBackClose(){},useEffect(){},
    ReactDOM:{createPortal:v=>v},React:{createElement:(_tag,_opts,...children)=>children.flat(Infinity)}});
  vm.runInContext(newsSource,ctx);
  for(const [lang,alert] of [["es","La app puede leer los avisos"],["en","The app can read alerts"],["ca","L'app pot llegir els avisos"]]){
    ctx.CURLANG=lang;
    const mixed={v:"mixed",t:"Plan",items:[alert,"APK","Android","Widget","Google Play","Apple Pay","3 instalments","2 installments"]};
    const actual=notes.find(n=>n.v==="4.26.287");
    const only={v:"other",t:"Extras",items:["Widget"]};
    ctx.RELEASE_NOTES=[mixed,only,actual,...notes.filter(r=>["4.26.284","4.26.206","4.26.232"].includes(r.v))];
    ctx.useState=v=>[typeof v==="function"?v():v===null?ctx.open:v,()=>{}];
    ctx.open=mixed.v;
    const rendered=ctx.WhatsNew({}).filter(v=>typeof v==="string").join("\n");
    for (const text of [alert,"APK","Android","Widget","Google Play","Extras"])
      assert.equal(rendered.includes(text),platform!=="ios",platform+" "+lang+" "+text);
    for (const text of ["Apple Pay","3 instalments","2 installments"])assert.ok(rendered.includes(text));
    ctx.open=actual.v;
    const lines=ctx.WhatsNew({}).filter(v=>typeof v==="string"&&v.startsWith("• "));
    assert.ok(lines.length>0);
    assert.equal(/acceso a notificaciones|notification access|accés a notificacions/i.test(lines.join("\n")),platform!=="ios");
    for (const version of ["4.26.284","4.26.206","4.26.232"]){
      ctx.open=version;
      const note=notes.find(n=>n.v===version);
      const items=ctx.rnItems(note,lang);
      const shown=ctx.WhatsNew({}).filter(v=>typeof v==="string"&&v.startsWith("• "));
      assert.equal(shown.length<items.length,platform==="ios",version+" "+lang+" lector o saldo de la víspera");
      if(version==="4.26.284"&&platform==="ios")assert.doesNotMatch(shown.join(" "),/reading notices|leer los avisos|llegir els avisos/i);
    }
    // Probar también el histórico anterior a los textos traducidos. Abrir la
    // tarjeta de una en una evita depender del límite de versiones visibles.
    for(const note of notes){
      ctx.RELEASE_NOTES=[note];
      ctx.open=note.v;
      const text=ctx.WhatsNew({}).filter(v=>typeof v==="string");
      const bullets=text.filter(v=>v.startsWith("• ")).map(v=>v.slice(2));
      if(platform!=="ios"){
        assert.deepEqual(bullets,Array.from(ctx.rnItems(note,lang)),platform+" "+note.v+" "+lang);
        continue;
      }
      const history=text.join("\n");
      const label=note.v+" "+lang;
      assert.doesNotMatch(history,/\b(Android|APKs?|OTA|widgets?)\b|Google (Play|Pay|Wallet)|permitir instalar|acceso a notificaciones|notification access|accés a notificacions/i,label);
      assert.doesNotMatch(history,/carpeta Descargas|se descarga igualmente|canal de pruebas|avisos? de update|toca para actualizar|Buscar actualización|app se actualiza sola/i,label);
      assert.doesNotMatch(history,/notificación de Trade Republic|Apuntar aquí mis gastos de TR|conectar Trade Republic|activar el apunte de Trade Republic/i,label);
      if(text.includes("v"+note.v))assert.ok(bullets.length,"tarjeta vacía "+label);
    }
  }
}

for(const platform of ["ios","android","web"]){
  const ctx=env(platform),events={},actions=[];
  Object.assign(ctx.window,{addEventListener:(k,fn)=>{events[k]=fn;},_mcApkUpdate:{versionCode:99},
    _mcOtaReady:{id:"old"},_mcNotifyUpdate:()=>actions.push("notify"),_mcCheckOtaUpdates:()=>actions.push("check"),
    _mcApplyChannelBundle:()=>actions.push("apply")});
  Object.assign(ctx,{useState:v=>[typeof v==="function"?v():v,()=>{}],setTimeout:fn=>fn(),setInterval:()=>0,
    _mcNative:platform!=="web",location:{search:"?canal=beta"},URLSearchParams,history:{replaceState(){}},
    mcSetChannel:v=>actions.push(v),showToast:()=>{}});
  vm.runInContext(slice(read("src/modules/12-boot.js"),"function mcOtaApagado()","/* ---------- CANAL")+
    slice(components,"function useUpdates()","/* Pantalla de bloqueo:")+
    "this.updates=useUpdates();\n"+slice(main,"/* Activar el canal beta","// CAPA 2 — vuelta del banco"),ctx);
  events["mc-sw-update"]?.();
  if(platform==="ios"){
    assert.equal(ctx.updates.apkUpd,null);
    assert.ok(!ctx.updates.updateReady&&!ctx.updates.otaReady&&!ctx.updates.otaDownloaded);
    assert.deepEqual(actions,[],"ninguna búsqueda, notificación ni cambio de canal en iOS");
    assert.equal(events["mc-apk-update"],undefined);
  }else{
    assert.equal(ctx.updates.apkUpd.versionCode,99);
    assert.equal(ctx.updates.otaReady,true);
    assert.deepEqual(actions,["check","beta","apply","notify"]);
  }
}

/* QUÉ PLUGINS LLEVA iOS (22/12/2026). El actualizador (Capgo) no entra en el binario: el OTA está
   apagado allí y solo aportaba su pod, sus dependencias y su cifrado. `cap sync ios` reescribe los
   pods del Podfile, así que la exclusión vive en `ios.includePlugins` de capacitor.config.json. Esa
   lista es CERRADA: un plugin nuevo se quedaría fuera de iOS sin ningún aviso, y por eso todo
   plugin de package.json tiene que estar en ella o aquí, con su motivo. */
const SIN_IOS={"@capgo/capacitor-updater":"iOS se actualiza instalando una versión nueva; el OTA es de Android"};
{
  const pkg=JSON.parse(read("package.json")), lock=JSON.parse(read("package-lock.json")).packages;
  const cap=JSON.parse(read("capacitor.config.json"));
  const deps=Object.keys({...pkg.dependencies,...pkg.devDependencies});
  // Un plugin de Capacitor se reconoce por pedir el núcleo; las dos plataformas también lo piden.
  const plugins=deps.filter(d=>lock["node_modules/"+d]?.peerDependencies?.["@capacitor/core"]&&!/^@capacitor\/(ios|android)$/.test(d));
  assert.ok(plugins.includes("@capacitor/app")&&plugins.includes("@capgo/capacitor-updater"),"se reconocen los plugins del lock");
  const enIOS=cap.ios?.includePlugins;
  assert.ok(Array.isArray(enIOS),"capacitor.config.json declara ios.includePlugins; sin ella cap sync mete todos en iOS");
  for(const p of plugins) assert.ok(enIOS.includes(p)!==!!SIN_IOS[p],p+": va en ios.includePlugins o en SIN_IOS con motivo, y no en los dos");
  for(const p of [...enIOS,...Object.keys(SIN_IOS)]) assert.ok(plugins.includes(p),p+" ya no es un plugin de package.json");

  // El Podfile guardado es lo que escribiría cap sync: ni un pod de más ni uno de menos.
  const pods=Array.from(slice(read("ios/App/Podfile"),"def capacitor_pods","\nend").matchAll(/^\s*pod '[^']+', :path => '\.\.\/\.\.\/node_modules\/([^']+)'/gm),m=>m[1]);
  assert.deepEqual(pods,["@capacitor/ios","@capacitor/ios",...enIOS],"pods de iOS");
  assert.doesNotMatch(read("ios/App/Podfile"),/^\s*pod '(Capgo\w*|ZIPFoundation|Alamofire|BigInt|Version)'/m);

  // Android se actualiza con ese plugin: ninguna lista puede quitárselo.
  assert.equal(cap.includePlugins,undefined,"una lista global también recortaría Android");
  assert.equal(cap.android?.includePlugins,undefined,"Android lleva todos los plugins");
  assert.equal(cap.plugins.CapacitorUpdater.autoUpdate,false);
  assert.ok(read("android/app/capacitor.build.gradle").includes("implementation project(':capgo-capacitor-updater')"));
  assert.ok(read("android/capacitor.settings.gradle").includes("../node_modules/@capgo/capacitor-updater/android"));
}

/* El arranque REAL de 12-boot sin el plugin registrado (así queda iOS): ni lanza, ni deja promesas
   abiertas, ni pide manifiestos, ni avisa. En Android, con él, sigue confirmando el bundle. */
for(const platform of ["ios","android"]){
  const ctx=env(platform),pedidas=[],avisos=[],timers=[],confirmado=[],datos=new Map([["_otaPending","99.0.0"],["_mcChannel","beta"]]);
  if(platform==="android") ctx.window.Capacitor.Plugins.CapacitorUpdater={
    notifyAppReady:()=>{confirmado.push(1);return Promise.resolve();},getNext:()=>Promise.resolve(null)};
  Object.assign(ctx,{CONFIG:{APP_VERSION:"4.26.0",CHANNEL:"stable"},cloud:{logEvent(){}},t:k=>k,tf:k=>k,Promise,
    localStorage:{getItem:k=>datos.has(k)?datos.get(k):null,setItem:(k,v)=>datos.set(k,String(v)),removeItem:k=>datos.delete(k)},
    fetch:url=>{pedidas.push(url);return Promise.resolve({ok:false,status:404,json:async()=>null,text:async()=>""});},
    CustomEvent:function(type){this.type=type;},clearTimeout(){},setTimeout:fn=>timers.push(fn)});
  ctx.window.dispatchEvent=e=>avisos.push(e.type);
  ctx.window.addEventListener=()=>{};
  // El arranque se traga sus excepciones: aquí se dejan salir para que un fallo no pase por bueno.
  const arranque=slice(read("src/modules/12-boot.js"),"var _mcNative=false;","if('serviceWorker' in navigator");
  const fin=arranque.lastIndexOf("}catch(e){}\n})();");
  assert.ok(fin>0,"final del arranque");
  vm.runInContext(arranque.slice(0,fin)+"}catch(e){ throw e; }\n})();",ctx);
  if(platform==="android"){
    await new Promise(r=>setTimeout(r,20));
    assert.equal(confirmado.length,1,"Android confirma el bundle que lleva");
    continue;
  }
  for(const fn of timers.splice(0)) fn();
  const w=ctx.window;
  for(const [name,call] of Object.entries({
    sync:()=>w._mcSyncOtaNative(),ota:()=>w._mcCheckOtaUpdates({manual:true,showToast:m=>avisos.push(m)}),
    apk:()=>w._mcCheckApkUpdate(),canal:()=>w._mcApplyChannelBundle({showToast:m=>avisos.push(m)}),
    pendiente:()=>w._mcRestoreOtaPending()})){
    let reloj;
    const r=await Promise.race([Promise.resolve(call()),new Promise((_,no)=>{reloj=setTimeout(()=>no(Error(name+" se queda colgado en iOS")),2000);})]);
    clearTimeout(reloj);
    assert.ok(!r,name+" no actualiza nada en iOS");
  }
  assert.deepEqual([pedidas,avisos,w.__mcApplyOta,ctx.calls.filter(([m])=>m==="showNotification")],[[],[],undefined,[]],"iOS arranca sin buscar ni avisar");
}

inTarget("PrivacyInfo.xcprivacy","Resources");
const privacy=read(ios+"PrivacyInfo.xcprivacy");
const profile=vm.runInNewContext(slice(core,"function perfilSinDatosBanco(","/* Para el push FRECUENTE")+
  slice(core,"function slimForCloud(","/* ---------- Desbloqueo biométrico")+
  'slimForCloud({settings:{profile:{fullName:"test",handle:"test",phone:"discard"}}}).settings.profile');
assert.deepEqual(Object.keys(profile).sort(),["fullName","handle"]);
assert.ok(core.includes("data:perfilSinDatosBanco(snapshot)"),"la copia diaria también conserva el nombre");
assert.ok(!plist.includes("ITSAppUsesNonExemptEncryption"));
assert.match(privacy, /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
assert.doesNotMatch(privacy, /<key>NSPrivacyCollectedDataTypeTracking<\/key>\s*<true\/>/);
const apiReasons={UserDefaults:"CA92.1",FileTimestamp:"C617.1"};
for(const [category,reason] of Object.entries(apiReasons)){
  const record=slice(privacy,"<string>NSPrivacyAccessedAPICategory"+category+"</string>","</dict>");
  assert.ok(record.includes("<string>"+reason+"</string>"),category);
}
const linked=["Name","EmailAddress","UserID","DeviceID","PaymentInfo","OtherFinancialInfo","PurchaseHistory","CustomerSupport","OtherUserContent","ProductInteraction","PerformanceData","CrashData","OtherDiagnosticData"];
for(const kind of linked){
  const record=slice(privacy,"<string>NSPrivacyCollectedDataType"+kind+"</string>","</dict>");
  assert.match(record,/<key>NSPrivacyCollectedDataTypeLinked<\/key>\s*<true\/>/);
  assert.match(record,/<key>NSPrivacyCollectedDataTypeTracking<\/key>\s*<false\/>/);
  assert.ok(record.includes("NSPrivacyCollectedDataTypePurpose"+(kind==="ProductInteraction"?"Analytics":"AppFunctionality")),kind);
  assert.doesNotMatch(record,/ThirdPartyAdvertising|DeveloperAdvertising/);
}
const alerts=read(ios+"LocalAlerts.swift");
assert.doesNotMatch(alerts,/removeAllPendingNotificationRequests|getDeliveredNotifications/);
assert.ok(alerts.includes('hasPrefix("fuvy.receipt.")'));
assert.ok(alerts.includes("await previous?.value"));
assert.ok(alerts.includes("ReceiptPlan.obsolete(")&&alerts.includes("plan.unchanged("),"conservar los avisos intactos");
assert.ok(alerts.includes("ReceiptPlan.fired("),"devolver solo los sellos vencidos, por mes");
const delegate=read(ios+"AppDelegate.swift");
assert.match(delegate,/didFinishLaunchingWithOptions[^{}]*\{\s*installAlerts\(\)/);
assert.match(delegate,/UNUserNotificationCenter\.current\(\)\.delegate = self/);
assert.match(delegate,/willPresent[\s\S]+\[\.banner, \.sound, \.list\]/);
assert.match(delegate,/didReceive response:[\s\S]+UNNotificationDefaultActionIdentifier[\s\S]+userInfo\["goto"\]/);
assert.ok(swift.includes("popover.sourceRect") && swift.includes("popover.sourceView"));
assert.ok(swift.includes("NSUserCancelledError")&&swift.includes("NSCocoaErrorDomain"),"cancelación explícita de una extensión");
assert.ok(swift.includes('"uri": NSNull()'),"no hay dirección permanente al compartir");

// No sellar el umbral durante la restauración de la sesión en iOS.
for(const platform of ["ios","android","web"]){
  const ctx=env(platform),flags=new Map();
  const marker=main.indexOf('"_bn"+th');
  const src=main.slice(main.lastIndexOf("  useEffect(function(){",marker),main.indexOf("\n  // Snapshot diario",marker));
  Object.assign(ctx,{state:{onboarded:true},locked:false,uid:null,showAuth:false,useRef:()=>({current:null}),alertCalendar:{ios:platform==="ios"},
    localStorage:{getItem:k=>flags.get(k),setItem:(k,v)=>flags.set(k,v)},eur0:String,tf:k=>k,
    dashboardBudgetStats:()=>({budget:100,against:80}),showToast(){},stateDeps:(s,keys)=>keys.map(k=>s[k]),RECIBO_STATE:["fixed","bankTx"]});
  ctx.vista=ctx.state;
  vm.runInContext("{"+owner+src+"}",ctx);
  assert.equal(flags.size===0,platform==="ios");
  ctx.uid="test";
  ctx.state._historyOwner="other";
  vm.runInContext("{"+owner+src+"}",ctx);
  if(platform==="ios") assert.equal(flags.size,0,"el presupuesto anterior no pertenece a la sesión nueva");
  ctx.state._historyOwner="test";
  vm.runInContext("{"+owner+src+"}",ctx);
  assert.equal(ctx.calls.filter(([m])=>m==="showNotification").length,platform==="web"?0:1);
}
// El empaquetado compartido debe conservar el contenido del fichero y el destino
// del portal. Ejercitar las funciones que usa el publicador, sin escribir en public/.
{
  const {transform}=await import("esbuild");
  const min=read("scripts/minify-html.mjs");
  const make=new Function("html","transform",slice(min,"const RCE =","async function minifyCss(")+"return minifyJs;");
  const app=`
    function preview(row,key){
      const text=JSON.stringify(row,["value"],2);
      const data=JSON.parse(text,(k,v)=>k==="value"?v+1:v);
      return ReactDOM.createPortal(React.createElement("pre",data),Object.prototype.hasOwnProperty.call(row,key),text);
    }
    function parseFile(text){ return JSON.parse(text); }
    function shareReply(result){ return Promise.resolve(result); }
    function shadow(Promise){ return Promise.resolve(7); }
    function local(JSON,ReactDOM,Object){
      return [JSON.stringify(1),JSON.parse("2"),ReactDOM.createPortal(),Object.prototype.hasOwnProperty.call({},"value")];
    }`;
  const aliases=["_RcP","_Js","_Jp","_has","_Pr"];
  const output=await make(app,transform)(app);
  const vendor=await make(app,transform)("/* ReactDOM */"+app);
  const taken=await make("let "+aliases.join(",")+";"+app,transform)(app);
  for(const name of aliases){
    assert.ok(output.includes("function "+name+"("),name+" en el monolito");
    assert.ok(output.split(name+"(").length>=3,name+" se usa además de declararse");
    assert.ok(!vendor.includes(name)&&!taken.includes(name),"respeta proveedor y nombre ocupado "+name);
  }
  const context=vm.createContext({React:{createElement:(_,row)=>row},ReactDOM:{},JSON:{},Promise});
  vm.runInContext(output,context);
  // Instrumentación instalada después del arranque. Debe ver los argumentos completos.
  const calls=[];
  for(const [obj,key] of [[context.JSON,"stringify"],[context.JSON,"parse"],[context.ReactDOM,"createPortal"]]){
    obj[key]=function(...args){
      assert.equal(this,obj);
      calls.push(key);
      return key==="createPortal"?args:JSON[key](...args);
    };
  }
  const row=Object.assign(Object.create({other:1}),{value:3,ignored:true});
  assert.deepEqual(context.preview(row,"value"),[{value:4},true,JSON.stringify({value:3},null,2)]);
  assert.deepEqual(calls,["stringify","parse","createPortal"]);
  assert.equal(context.preview(row,"other")[1],false);
  assert.throws(()=>context.parseFile("{"),SyntaxError);
  const pending=Promise.resolve({cancelled:true});
  assert.equal(context.shareReply(pending),pending,"preservar la promesa del puente");
  assert.deepEqual(await context.shareReply({then:done=>done({ok:true})}),{ok:true});
  assert.equal(context.shadow({resolve:n=>2*n}),14);
  const local=context.local({stringify:()=>1,parse:()=>2},{createPortal:()=>3},{prototype:{hasOwnProperty:()=>4}});
  assert.deepEqual(Array.from(local),[1,2,3,4],"no sustituir referencias locales");
  // Nativas por referencia (23/12/2026): mismo resultado que sin minificar, y el almacén, el DOM y los eventos ni se tocan.
  const sueltas=["Number.isSafeInteger(9)","Number.isSafeInteger(2**53)","Number.isInteger(2.5)","Array.from({length:2},(_,i)=>i+1)","Array.from(new Set([3,3])) instanceof Array",
    "Object.create({a:1}).a","Object.getPrototypeOf(Object.create(null))","Object.defineProperty({},'b',{value:2}).b"];
  const vivas=["localStorage.getItem(a)","localStorage.setItem(a,a)","window.addEventListener(a,a)","window.dispatchEvent(a)","document.querySelector(a)","document.getElementById(a)","Date.now()","Math.random()"];
  const fuente='function pinta(){return React.createElement("p")}function sueltas(){return ['+sueltas.join(",")+"]}"+
    vivas.map((c,i)=>`function v${i}(a){return ${c}}`).join("")+"function tapado(Array){return Array.from(1)}";
  const salida=await make(fuente,transform)(fuente),cx=vm.createContext({React:{createElement(){}}});
  vm.runInContext(salida,cx);
  assert.equal(JSON.stringify(cx.sueltas()),JSON.stringify(vm.runInNewContext("["+sueltas.join(",")+"]")));
  const cuerpo=salida.slice(salida.indexOf("function sueltas"),salida.indexOf("function v0"));
  for(const n of ["Number.isSafeInteger","Number.isInteger","Array.from","Object.create(","Object.defineProperty"])assert.ok(!cuerpo.includes(n),n+" va por referencia");
  for(const c of vivas)assert.ok(salida.includes(c),c+" se queda como está");
  assert.equal(cx.tapado({from:x=>x+1}),2,"un Array propio no se sustituye");
}
// La subida a la App Store rechaza el icono normal con alfa: que salte aquí y no el día de publicar.
{
  const dir=ios+"Assets.xcassets/AppIcon.appiconset/";
  // Tipo de color de la cabecera PNG: 0 gris, 2 RGB sin alfa, 6 RGB con alfa.
  const iconos=[["normal","icono-1024.png",2],["dark","icono-1024-oscuro.png",6],["tinted","icono-1024-tintado.png",0]];
  const {images}=JSON.parse(read(dir+"Contents.json"));
  assert.deepEqual(images.map(i=>[i.appearances?.[0].value||"normal",i.filename]),iconos.map(i=>i.slice(0,2)));
  for(const i of images){
    assert.deepEqual([i.idiom,i.platform,i.size],["universal","ios","1024x1024"]);
    if(i.appearances) assert.deepEqual(i.appearances.map(a=>a.appearance),["luminosity"]);
  }
  assert.deepEqual(readdirSync(dir).sort(),["Contents.json",...iconos.map(i=>i[1])].sort(),"icono de más o de menos");
  for(const [,file,color] of iconos){
    const png=readFileSync(dir+file);
    assert.equal(png.toString("latin1",1,4),"PNG",file);
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[25]],[1024,1024,color],file);
    if(color!==6) assert.equal(png.indexOf("tRNS"),-1,file+" con transparencia");
  }
  assert.equal(pbx.match(/ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;/g).length,2);
}
// Arranque del sistema liso y del color de la carga web: la ardilla sale en ella de un salto y, si ya
// estuviera pintada aquí, se apagaría y volvería a entrar (22/12/2026).
{
  const launch=read(ios+"Base.lproj/LaunchScreen.storyboard");
  const color=launch.match(/<color key="backgroundColor" red="([\d.]+)" green="([\d.]+)" blue="([\d.]+)" alpha="1" colorSpace="custom" customColorSpace="sRGB"\/>/);
  assert.deepEqual(color?.slice(1).map(v=>Math.round(v*255)),[0x0B,0x14,0x0F],"fondo del storyboard");
  assert.doesNotMatch(launch,/<subviews>|<image /,"el arranque no lleva dibujo");
  assert.ok(!readdirSync(ios+"Assets.xcassets").includes("Splash.imageset"),"imagen de arranque que ya nadie usa");
  assert.equal(JSON.parse(read("capacitor.config.json")).ios.backgroundColor,"#0B140F","WebView antes de pintar la web");
}
console.log("ios-nativa · puente, calendario, exportación, banco, plataforma, proyecto, icono y arranque OK");
