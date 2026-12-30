import subprocess, sys, re, time, os, xml.etree.ElementTree as ET
QUE, OUT = sys.argv[1], sys.argv[2]; APK = sys.argv[3] if len(sys.argv) > 3 else ""
P = "com.micartera.app"; n = 0; res = []
def adb(*a, t=120, raw=False):
    try: r = subprocess.run(["adb", *a], capture_output=True, timeout=t)
    except subprocess.TimeoutExpired: return b"" if raw else "TIMEOUT"
    return r.stdout if raw else (r.stdout + r.stderr).decode("utf8", "replace").strip()
def sh(c, t=120): return adb("shell", c, t=t)
def ok(name, cond, info="", hard=True):
    s = "OK " if cond else ("FALLO" if hard else "NO  "); res.append((s, name, str(info)[:400])); print(">>", s, name, "|", str(info)[:400])
def save(f, s): open(f"{OUT}/{f}", "w").write(s)
def nodes():
    for _ in range(5):
        sh("rm -f /sdcard/u.xml"); sh("uiautomator dump /sdcard/u.xml", 40)
        x = adb("exec-out", "cat", "/sdcard/u.xml", raw=True).decode("utf8", "replace")
        if "<hierarchy" in x: break
        time.sleep(2)
    else: return [], ""
    out = []
    for e in ET.fromstring(x[x.index("<hierarchy"):] if not x.startswith("<?xml") else x.encode()).iter("node"):
        b = list(map(int, re.findall(r"-?\d+", e.get("bounds", ""))))
        tx = (e.get("text") or "").strip(); d = (e.get("content-desc") or "").strip()
        if (tx or d) and len(b) == 4: out.append((tx, d, b))
    return out, x
def shot(name):
    global n; n += 1; f = f"{n:02d}-{name}"
    open(f"{OUT}/{f}.png", "wb").write(adb("exec-out", "screencap", "-p", raw=True))
    ns, x = nodes(); save(f + ".xml", x)
    print("==", f, [a or d for a, d, b in ns][:60]); return ns
def find(rx, ns=None):
    for a, d, b in (nodes()[0] if ns is None else ns):
        if (re.search(rx, a) or re.search(rx, d)) and b[3] > b[1] and b[2] > b[0]: return (b[0]+b[2])//2, (b[1]+b[3])//2
def tap(rx, t=20):
    end = time.time() + t
    while time.time() < end:
        p = find(rx)
        if p: sh("input tap %d %d" % p); time.sleep(1.5); print("tap", rx, p); return p
        time.sleep(1)
    print("no encuentro", rx)
def home(): sh("input keyevent HOME"); time.sleep(2)
def pk(k):
    m = re.search(k + r"=([^\r\n]+)", sh(f"dumpsys package {P}")); return m.group(1).strip() if m else None
def abre():
    sh("logcat -c"); sh(f"am start -W -n {P}/.MainActivity"); time.sleep(10)
    for _ in range(20):
        if nodes()[0]: break
        time.sleep(2)
    time.sleep(3)
def esc(v):
    for k in ("window_animation_scale", "transition_animation_scale", "animator_duration_scale"): sh(f"settings put global {k} {v}")
def red(on): v = "enable" if on else "disable"; sh(f"svc wifi {v}"); sh(f"svc data {v}"); time.sleep(4)
def ve(ns): return any("43,21" in (a or d) for a, d, _ in ns)
def sinfallo(q):
    # El FATAL EXCEPTION de UiAutomation lo provoca el propio volcado de pantalla: solo cuenta el de la app.
    l = adb("logcat", "-d", "-b", "main,system,crash").splitlines(); bad = []
    save(f"logcat-{q}.txt", "\n".join(x for x in l if re.search(r"AndroidRuntime|FATAL|Fatal signal|ANR in|micartera|MiCartera|Capacitor|chromium", x)))
    for i, x in enumerate(l):
        if "FATAL EXCEPTION" in x:
            j = " / ".join(l[i:i+4])
            if P in j: bad.append(j)
            else: print("FATAL ajeno:", j)
        elif ("ANR in" in x and P in x) or ("Fatal signal" in x and "micartera" in x): bad.append(x)
    pid = sh(f"pidof {P}"); ok(f"{q}: sin FATAL/ANR de la app y proceso vivo", not bad and pid, bad[:2] or "pid " + pid)
def cajon(tag, k=1.0):
    def desliza(a, b): sh("input swipe %d %d %d %d 300" % (540*k, a*k, 540*k, b*k)); time.sleep(3)
    home(); desliza(1900, 500); ns = shot("cajon-" + tag); p = find("^Fuvy$", ns)
    if not p: desliza(1700, 700); ns = shot("cajon-" + tag + "-2"); p = find("^Fuvy$", ns)
    return p, ns
def graba(nombre, p, seg=14):
    f = f"/sdcard/{nombre}.mp4"; v = subprocess.Popen(["adb", "shell", f"screenrecord --bit-rate 12000000 --time-limit {seg} {f}"])
    time.sleep(3); sh("input tap %d %d" % p)
    try: v.wait(seg + 60)
    except subprocess.TimeoutExpired: v.kill()
    time.sleep(1); adb("pull", f, f"{OUT}/{nombre}.mp4"); t = f"{OUT}/{nombre}.mp4"; print("video", nombre, os.path.exists(t) and os.path.getsize(t))
def mira(tag, t=60):
    # La web tarda en dar su arbol de accesibilidad: se espera a que haya textos de la app, no a un tiempo fijo.
    fin = time.time() + t
    while time.time() < fin and len(nodes()[0]) < 8: time.sleep(2)
    ns = shot(tag)
    if find(r"^(Entendido|Got it)", ns): tap(r"^(Entendido|Got it)", 5); ns = shot(tag + "-b")
    return ns
def gasto(tag):
    ns = mira(tag); todo = [a or d for a, d, _ in ns]
    ok(f"{tag}: pinta la app y no vuelve a la bienvenida", len(todo) > 5 and not any(re.search(r"Bienvenido|^Welcome|Algo se ha torcido", x) for x in todo), todo[:8])
    v = ve(ns); print("gasto en la primera pantalla:", v)
    if not v: tap(r"^(Gastos|Expenses)$", 8); v = ve(shot(tag + "-gastos"))
    ok(f"{tag}: el gasto 43,21 se VE", v)

def prueba():
    print("id", sh("getprop ro.build.fingerprint"), sh("getprop persist.sys.locale"), "|", sh("dumpsys webviewupdate | grep -i current"))
    sh("settings put global hide_error_dialogs 1"); esc(0); red(False)   # sin red: ni telemetria ni web nueva por el camino
    sh("input keyevent 82"); sh("svc power stayon true"); time.sleep(10); print("ping:", sh("ping -c1 -W2 8.8.8.8 | tail -2"))
    # --- 73, con un gasto inventado ---
    i = adb("install", f"{APK}/a73.apk", t=300); ok("instala la 73", "Success" in i, i)
    sh(f"pm grant {P} android.permission.POST_NOTIFICATIONS"); abre(); shot("73-arranque")
    tap(r"^(Empezar|Start)"); tap(r"^(Siguiente|Next)"); [tap(r"^\+$", 8) for _ in range(3)]; shot("73-presupuesto")
    tap(r"^(Empezar con|Start with)"); time.sleep(4); shot("73-tras-bienvenida")
    tap(r"^(Saltar|Skip)$", 12); tap(r"^(Entendido|Got it)", 4); shot("73-inicio")
    tap(r"^(Apuntar|Add|Log)"); time.sleep(2)
    for k in (r"^4$", r"^3$", r"^[,.]$", r"^2$", r"^1$"): tap(k, 8)
    p = None
    for a, d, b in shot("73-apuntar"):
        if "43" in (a or d) and re.search(r"(?i)apuntar|add|guardar", a or d): p = ((b[0]+b[2])//2, (b[1]+b[3])//2)
    if p: sh("input tap %d %d" % p)
    else: tap(r"(?i)^(✓ *)?(apuntar|guardar|add)\b.*\d", 5)
    time.sleep(4); ok("73: el gasto 43,21 se VE", ve(shot("73-con-gasto"))); sinfallo("73")
    p, ns = cajon("73"); ok("73 en el cajon", p)
    f0, v0 = pk("firstInstallTime"), pk("versionCode"); ok("versionCode 73", (v0 or "").startswith("73"), f"{v0} | {pk('versionName')} | {f0}")
    # --- 74 encima, sin desinstalar ---
    sh("logcat -c"); i = adb("install", "-r", f"{APK}/a74.apk", t=300); ok("adb install -r de la 74", "Success" in i, i)
    f1, v1, m1 = pk("firstInstallTime"), pk("versionCode"), pk("versionName")
    ok("versionCode 74 y versionName 4.26.402", (v1 or "").startswith("74") and m1 == "4.26.402", f"{v1} | {m1}"); ok("firstInstallTime igual", f0 and f0 == f1, f"{f0} -> {f1}")
    esc(1); time.sleep(3)   # con las animaciones a 0 la app entiende «reducir movimiento» y no hay ardilla que mirar
    p, ns = cajon("74"); ok("74: el cajon dice Fuvy y no el nombre viejo", p and not find("Aely|Mi Cartera", ns))
    graba("arranque-1-tras-actualizar", p, 16); gasto("74-tras-actualizar"); sinfallo("74-tras-actualizar")
    # --- arranque en frio, ya con la 74 ---
    home(); sh(f"am force-stop {P}"); sh("logcat -c"); abre(); gasto("74-frio"); sinfallo("74-frio")
    # El widget sigue registrado tras el salto; que sume un pago de verdad no se puede ver aqui.
    ok("74: el widget sigue registrado", "MiCarteraWidget" in sh("dumpsys appwidget"))
    ok("al acabar sigue en la 74", (pk("versionCode") or "").startswith("74"), pk("versionCode"))

try: {"prueba": prueba}[QUE]()
except Exception as e:
    import traceback; traceback.print_exc(); ok("guion", False, repr(e)); shot("excepcion")
t = "\n".join(" ".join(r[:2]) + " | " + r[2] for r in res); save("RESUMEN.txt", t); print("\n" + t)
sys.exit(any(r[0] == "FALLO" for r in res))
