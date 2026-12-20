import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const read = file => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const core = read("src/modules/00-core.js");
const main = read("src/modules/11-app-main.js");
const ui = read("src/modules/02-ui-shared.js");
const ios = "ios/App/App/";
const pbx = read("ios/App/App.xcodeproj/project.pbxproj");
const plist = read(ios + "Info.plist");
function slice(src, start, end) {
  const i = src.indexOf(start), j = src.indexOf(end, i + start.length);
  assert.ok(i >= 0 && j > i, start);
  return src.slice(i, j);
}
const methods = ["bioAvailable","bioVerify","ensureNotifPerm","showNotification","consumeGoto","setAlertData","saveToDownloads"];
const java = read("android/app/src/main/java/com/micartera/app/MiCarteraPlugin.java");
const android = Array.from(java.matchAll(/public void (\w+)\(PluginCall call\)/g), m => m[1]);
function env(platform) {
  const calls = [], values = new Map(), listeners = {};
  const nat = Object.fromEntries((platform === "ios" ? methods : android).map(name =>
    [name, async options => { calls.push([name, options]); return { available:true, ok:true, fired:[] }; }]));
  nat.addListener = (name, fn) => {
    listeners[name] = fn;
    return {remove(){ delete listeners[name]; }};
  };
  nat.removeAllListeners = () => {};
  const ctx = vm.createContext({ calls, listeners, nat:platform === "web" ? null : nat,
    store:{get:k=>values.get(k), set:(k,v)=>values.set(k,v)}, navigator:{}, location:{protocol:"https:"},
    window:{ Capacitor:{ getPlatform:()=>platform, isNativePlatform:()=>platform!=="web",
      Plugins:platform==="web"?{}:{MiCartera:nat} } }, uid:"test", useEffect:fn=>{ctx.cleanup=fn();} });
  vm.runInContext(slice(core, "function natPlugin()", "/* UNA SOLA AUTORIZACIÓN") + "\nthis.bio=bio;",ctx);
  return ctx;
}
for (const platform of ["ios","android","web"]) {
  const ctx = env(platform);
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
  const owner=slice(main,"const alertOwner=useRef","// Calendario de cargos del mes");
  vm.runInContext("{"+owner+"}",ctx);
  assert.equal(ctx.calls.filter(([m])=>m==="setAlertData").length,0);
  const calendar=slice(main,"const alertCalendar=useMemo","// Avisos de presupuesto");
  vm.runInContext(calendar,ctx);
  await new Promise(resolve=>setImmediate(resolve));
  const sets=ctx.calls.filter(([m])=>m==="setAlertData");
  assert.equal(sets.length,platform==="ios"?1:platform==="android"?2:0);
  assert.equal(ctx.calls.some(([m])=>m==="showNotification"),platform==="android");
  if(platform==="ios"){
    const cal=sets[0][1];
    assert.equal(cal.charges[0].generic.body,"ca.rc_body_tmrw");
    assert.ok(cal.charges.some(c=>c.ym==="2027-01"&&c.day===1));
    ctx.uid=null;
    ctx.calls.length=0;
    vm.runInContext("{"+owner+"}",ctx);
    assert.ok(ctx.calls.some(([m,c])=>m==="setAlertData"&&c.signedOut&&c.charges.length===0));
    vm.runInContext("{"+calendar+"}",ctx);
    assert.ok(!ctx.calls.some(([m,c])=>m==="setAlertData"&&c.charges.length));
  }
}

inTarget("ReceiptTests.swift","Sources","ReceiptTests");
inTarget("ReceiptPlan.swift","Sources","ReceiptTests");
assert.ok(read(".github/workflows/ios-build.yml").includes("xcodebuild test -workspace ios/App/App.xcworkspace -scheme ReceiptTests"));

for(const platform of ["ios","android","web"]){
  const ctx=env(platform), messages=[];
  let downloads=0;
  Object.assign(ctx,{Blob,URL,setTimeout,t:k=>k,errTxt:()=>"error",
    document:{body:{appendChild(){}},createElement:()=>({click(){downloads++;},remove(){}})},
    FileReader:class { readAsDataURL(){this.result="data:;base64,YQ==";this.onload();} }});
  vm.runInContext(slice(ui,"function saveMonthReport(","/* ==="),ctx);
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

// El montaje puede preceder a la entrega de Safari, o la URL puede llegar con la app cerrada.
for (const platform of ["ios","android","web"]) {
  const ctx=env(platform), values=new Map(), actions=[];
  let visible, pending="bank|ok";
  Object.assign(ctx,{
    document:{visibilityState:"visible",addEventListener:(k,fn)=>{visible=fn;},removeEventListener(){visible=null;}},
    localStorage:{setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k),removeItem:k=>values.delete(k)},
    cloud:{session:async()=>({user:{id:"test"}}),bankConfirm:async tok=>{actions.push(tok);return true;}},
    sessionRef:{current:null},bancoConectado:()=>actions.push("ok"),showToast:()=>{},t:k=>k
  });
  if(ctx.nat) ctx.nat.consumeGoto=async()=>{const result={goto:pending}; pending=null;return result;};
  vm.runInContext(slice(core,"const BANK_VUELTA_KEY=","/* En la APK la vuelta")+
    slice(core,"function bankConfirmToken(","function bankConnectOnce(")+
    'bankVueltaAbre("test", Date.now());\n'+slice(main,"const conTitular=function(fn)","// Copia de seguridad diaria"),ctx);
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
  ctx.cleanup();
  await settle();
  assert.equal(ctx.listeners.gotoReady,undefined);
}
inTarget("BankReturn.swift","Sources","ReceiptTests");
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

inTarget("PrivacyInfo.xcprivacy","Resources");
const privacy=read(ios+"PrivacyInfo.xcprivacy");
assert.ok(!plist.includes("ITSAppUsesNonExemptEncryption"));
assert.match(privacy, /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
assert.doesNotMatch(privacy, /<key>NSPrivacyCollectedDataTypeTracking<\/key>\s*<true\/>/);
for(const category of ["UserDefaults","FileTimestamp"]) assert.ok(privacy.includes("NSPrivacyAccessedAPICategory"+category));
for(const reason of ["CA92.1","C617.1"]) assert.ok(privacy.includes("<string>"+reason+"</string>"));
for(const kind of ["EmailAddress","UserID","DeviceID","PaymentInfo","OtherFinancialInfo","PurchaseHistory","CustomerSupport","OtherUserContent","ProductInteraction","PerformanceData","CrashData","OtherDiagnosticData"])
  assert.ok(privacy.includes("<string>NSPrivacyCollectedDataType"+kind+"</string>"),kind);
const alerts=read(ios+"LocalAlerts.swift");
assert.doesNotMatch(alerts,/removeAllPendingNotificationRequests|getDeliveredNotifications/);
assert.ok(alerts.includes('hasPrefix("fuvy.receipt.")'));
assert.ok(alerts.includes("await previous?.value"));
assert.ok(swift.includes("popover.sourceRect") && swift.includes("popover.sourceView"));

// No sellar el umbral durante la restauración de la sesión en iOS.
for(const platform of ["ios","android","web"]){
  const ctx=env(platform),flags=new Map();
  const marker=main.indexOf('"_bn"+th');
  const src=main.slice(main.lastIndexOf("  useEffect(function(){",marker),main.indexOf("\n  // Snapshot diario",marker));
  Object.assign(ctx,{state:{onboarded:true},locked:false,uid:null,showAuth:false,
    localStorage:{getItem:k=>flags.get(k),setItem:(k,v)=>flags.set(k,v)},eur0:String,tf:k=>k,
    dashboardBudgetStats:()=>({budget:100,against:80}),showToast(){}});
  vm.runInContext(src,ctx);
  assert.equal(flags.size===0,platform==="ios");
  ctx.uid="test";
  vm.runInContext(src,ctx);
  assert.equal(ctx.calls.filter(([m])=>m==="showNotification").length,platform==="web"?0:1);
}
console.log("ios-nativa · puente, calendario, exportación, banco, plataforma y proyecto OK");
