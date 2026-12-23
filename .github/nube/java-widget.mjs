/* El widget de verdad: el Java del repo (árbitro, ventana y `applyMonth`) con las fotos que manda el servidor a la publicada y a la rama.
   uso: node java-widget.mjs <árbol> <casos.json> */
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process";
const [,,raiz,fich]=process.argv, J=path.join(raiz,"android/app/src/main/java/com/micartera/app"), casos=JSON.parse(fs.readFileSync(fich,"utf8"));
const w=fs.readFileSync(path.join(J,"MiCarteraWidget.java"),"utf8").replaceAll("\r\n","\n"), i=w.indexOf("    private static boolean applyMonth("), f=w.indexOf("\n    }\n",i)+7;
if(i<0||f<7) throw new Error("sin ancla applyMonth");
const cuerpo=w.slice(i,f).replace("System.currentTimeMillis()","AHORA"); if(!cuerpo.includes("AHORA")) throw new Error("sin reloj");
// Lo que pinta `build()`: sin dato si hay un pago sin conciliar; el límite sale de `budget`.
for(const x of ['p.getBoolean("unknownPending", false)','mesDistinto || sinDato ? "—" : eur0(spent)','mesDistinto ? t[WidgetPeriod.SIN_DATOS] : t[WidgetPeriod.ABRE_APP]']) if(!w.includes(x)) throw new Error("build() ha cambiado: "+x);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"w-"));
for(const x of ["WidgetSnapshotArbiter.java","WidgetPeriod.java"]) fs.copyFileSync(path.join(J,x),path.join(dir,x));
fs.writeFileSync(path.join(dir,"Prueba.java"),`package com.micartera.app;
public class Prueba {
  static long AHORA;
${cuerpo}
  public static void main(String[] z) throws Exception {
    for (String l : java.nio.file.Files.readAllLines(java.nio.file.Paths.get(z[0]), java.nio.charset.StandardCharsets.UTF_8)) {
      String[] c = l.split("\\u0001", -1); AHORA = Long.parseLong(c[0]); long start = Long.parseLong(c[1]); double lim = Double.parseDouble(c[4]);
      if (!WidgetPeriod.acceptApp(2, c[2], start, AHORA)) { System.out.println("caducada"); continue; }
      WidgetSnapshotArbiter.State s = new WidgetSnapshotArbiter.State();
      WidgetSnapshotArbiter.app(s, start, 10, lim, lim - 10, 500.0, 600.0, "sabadell", "Cuenta", "", "");
      long t = WidgetSnapshotArbiter.begin(s);
      boolean foto = !c[5].isEmpty();
      applyMonth(s, 2, c[2], c[3], t, start, AHORA, "e1", "k1", foto ? Double.parseDouble(c[6]) : 10, foto ? Double.parseDouble(c[7]) : 900, foto ? Double.parseDouble(c[8]) : 890,
        foto ? Double.parseDouble(c[9]) : Double.NaN, foto ? Double.parseDouble(c[10]) : Double.NaN, 20, foto && c[11].equals("1"), foto && c[12].equals("1"), foto ? 2 : 0, foto ? c[2] : "", c[5]);
      boolean sin = s.unknownPending || s.journalFull, viejo = WidgetPeriod.stale(2, c[2], s.periodStart, AHORA);
      System.out.println(sin || viejo ? "— " + WidgetPeriod.labels(2, "es", c[2], "neto")[viejo ? WidgetPeriod.SIN_DATOS : WidgetPeriod.ABRE_APP] : "limite " + s.budget);
    }
  }
}`);
const S="\u0001", lin=(x,r)=>{ const n=(r||x.pub||x.rama).readAt, sc=JSON.parse(x.ini.scope); return [n,x.ini.start,x.ini.kind,x.ini.scope,x.ini0??sc[5]].concat(r?[r.scope,r.spent,r.budget,r.budgetLeft,r.shownDelta,r.againstDelta,r.counts,r.cashCounts]:["","","","","","","",""]).join(S); };
const usa=casos.filter(x=>x.pub), corre=(a)=>{ fs.writeFileSync(path.join(dir,"c.txt"),a.join("\n"),"utf8"); const r=spawnSync("java",["-Dfile.encoding=UTF-8","-Dstdout.encoding=UTF-8","-cp",dir,"com.micartera.app.Prueba",path.join(dir,"c.txt")],{encoding:"utf8"}); if(r.status!==0) throw new Error(r.stderr); return r.stdout.trim().split(/\r?\n/); };
const jc=spawnSync("javac",["-encoding","UTF-8","-d",dir,...["WidgetSnapshotArbiter","WidgetPeriod","Prueba"].map(x=>path.join(dir,x+".java"))],{encoding:"utf8"}); if(jc.status!==0){ console.log("NO COMPILA",jc.stderr||jc.error); process.exit(2); }
const R=corre(usa.map(x=>lin(x,x.rama))), P=corre(usa.map(x=>lin({...x,ini:{...x.ini,scope:x.pub.scope}},x.pub))), cta={}, ap=k=>cta[k]=(cta[k]||0)+1; let mal=0;
if(R.length!==usa.length||P.length!==usa.length) throw new Error("faltan filas");
usa.forEach((x,k)=>{ const lim=JSON.parse(x.ini.scope)[5], bien=x.pub.budget===lim, r=R[k], p=P[k], quiere=x.rama?"limite "+Number(lim).toFixed(1):"— Abre la app para actualizar";
  ap((bien?"publicada bien":"publicada FALSO")+" · "+p.replace(/[\d.]+/,"N")+" → rama "+r.replace(/[\d.]+/,"N")); if(r!==quiere&&r!=="caducada"||(p.startsWith("limite")&&bien&&!r.startsWith("limite"))){ mal++; if(mal<4) console.log("MAL",r,"|",p,"| quería",quiere,JSON.stringify(x).slice(0,600)); } });
fs.rmSync(dir,{recursive:true,force:true}); console.log("Java:",usa.length,"casos",cta,"mal",mal); process.exit(mal||!usa.length?1:0);
