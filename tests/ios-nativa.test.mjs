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
    await assert.rejects(ctx.bio.enable(), /au_bio_need/);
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
assert.ok(swift.includes("bridge?.registerPluginInstance(MiCarteraPlugin())"));

assert.match(plist, /<key>NSFaceIDUsageDescription<\/key>\s*<string>[^<]+/);
inTarget("InfoPlist.strings","Resources");
for (const lang of ["es","en","ca"]) {
  const name = lang+".lproj/InfoPlist.strings";
  assert.ok(pbx.includes("path = "+name+";"));
  assert.match(read(ios+name),/NSFaceIDUsageDescription.*Face ID/);
}
assert.equal(swift.match(/LAContext\(\)/g).length,2);
assert.equal(swift.match(/\.deviceOwnerAuthentication\b/g).length,2);
