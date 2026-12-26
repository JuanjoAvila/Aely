"""Que hace el navegador con un enlace que reclama la app de un banco FICTICIO, por el camino de hoy (enlace normal) y por la pestana (openBankTab).
Uso: emu.py <saltos|vueltas|otros|salidas> <salida> <carpeta con apk, ca y back.html>. Nada sale del emulador: solo existe el servidor de aqui."""
import http.server, io, json, os, re, secrets, socketserver, ssl, string, subprocess, sys, threading, time, traceback, urllib.parse, urllib.request
import websocket
from PIL import Image
GRUPO, OUT, DIR = sys.argv[1:4]
P = "com.micartera.app.debug"; ACT = f"{P}/com.micartera.app.MainActivity"; CH = "com.android.chrome"; BR = "com.brave.browser"; BANCO = "test.bancoficticio"; NAV = "test.navegador"; LZ = "test.lanzador"
D = ".banco-ficticio.test"; ENL, APP, VUE, WEB = "https://enlace" + D, "https://app" + D, "https://vuelta" + D, "https://web" + D
SAL = "https://salida.otra-ficticia.test"   # OTRO dominio registrable, como Enable Banking frente al banco: Chrome puede recordar «Sitio para ordenador» por sitio
CAMPANA = "https://ad.caixabank.es/ahorro/ventajasdepoboni?entw=26793f5b15f9df7003376d6a85ce01a3"   # enlace publico de campana, no de autorizacion
T0 = time.time(); notas, MU, n = [], [], 0; REPS = 3

# ---------- servidor: las tres webs ficticias ----------
LOG = []   # (t, host, ruta, id)
UAS = {}   # (host, ruta, enlace) -> [identificacion de cada peticion]
CON = {}   # enlace -> si su PRIMERA peticion ya traia la galleta de una visita anterior (las siguientes la traen siempre): la sesion NO esta aislada
def visto(host, ruta, u): return any(h == host and r == ruta and i == u for _, h, r, i in list(LOG))
CSS = "position:fixed;left:0;right:0;top:18%;bottom:0;width:100%;font-size:26px;border:0;margin:0;display:flex;align-items:center;justify-content:center;background:#264;color:#fff;text-decoration:none"
def baliza(u): return "<script>(function(){var u=" + json.dumps(u) + ";function b(k){try{navigator.sendBeacon('/'+k+'?u='+u)}catch(e){}}requestAnimationFrame(function(){requestAnimationFrame(function(){setTimeout(function(){b('listo')},250)})});addEventListener('pointerdown',function(){b('toque')},true)})()</script>"
def pag(tit, cuerpo, u): return f"<!doctype html><html lang=es><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>{tit}</title><body style='font-family:sans-serif'><h2>{tit}</h2>{cuerpo}{baliza(u)}</body></html>"
BACK = open(f"{DIR}/back.html", encoding="utf8").read(); AUTO = "setTimeout(function(){ location.href=target; },400);"; assert BACK.count(AUTO) == 1
class H(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(s, *a): pass
    def manda(s, cuerpo, cod=200, **cab):
        b = cuerpo.encode(); s.send_response(cod); s.send_header("Content-Type", "text/html; charset=utf-8"); s.send_header("Content-Length", str(len(b))); s.send_header("Cache-Control", "no-store"); s.send_header("Set-Cookie", "vieja=1; Max-Age=86400; Secure; Path=/")
        for k, v in cab.items(): s.send_header(k, v)
        s.end_headers(); s.wfile.write(b)
    def do_POST(s): s.rfile.read(int(s.headers.get("Content-Length") or 0)); s.do_GET()
    def do_GET(s):
        x = urllib.parse.urlparse(s.path); q = {k: v[0] for k, v in urllib.parse.parse_qs(x.query).items()}; h = "https://" + s.headers.get("Host", "").split(":")[0]; r = x.path; u = q.get("u", "")
        LOG.append((round(time.time() - T0, 2), h, r, u))
        UAS.setdefault((h, r, u), []).append(s.headers.get("User-Agent") or "")
        CON.setdefault(u, "vieja=1" in (s.headers.get("Cookie") or ""))
        if r in ("/listo", "/toque"): return s.manda("")
        if h == WEB and r == "/entra": return s.manda(pag("WEB del banco ficticio", "<p>Sigue en el navegador</p>", u))
        if h == APP and r == "/ad":   # Lo mismo que hace ad.caixabank.es: decide aqui, por la identificacion; el movil prueba el esquema propio y a los 750 ms sigue
            if es_movil(s.headers.get("User-Agent") or ""): return s.manda("<!doctype html><title>ad</title><h2>Pagina de movil</h2><script>window.onload=function(){setTimeout(function(){if(!document.hidden)location.href=" + json.dumps(f"{WEB}/entra?u={u}") + "},750);location.href=" + json.dumps(f"bancoficticio://ad?u={u}") + "}</script>")
            return s.manda("<!doctype html><title>ad</title>Redirecting...<script>location.replace(" + json.dumps(f"{WEB}/entra?u={u}") + ")</script>")
        if h == APP and r == "/entra": return s.manda(pag("WEB del banco ficticio", "<p>Sigue en el navegador</p>", u))
        if h == VUE and r == "/back.html":
            c = BACK.replace("</style>", ".btn{" + CSS + "}</style>").replace("</body>", baliza(u) + "</body>")
            return s.manda(c.replace(AUTO, "") if q.get("sin") else c)
        if h not in (ENL, SAL): return s.manda("nada", 404)
        d = q.get("d", "app"); cola = urllib.parse.urlencode({"u": u, "d": d, "q": q.get("q", ""), "lento": q.get("lento", "")}); esc = lambda z: z.replace("&", "&amp;")
        dest = {"ad": f"{APP}/ad?u={u}", "real": CAMPANA, "app": f"{APP}/entra?u={u}", "propio": f"bancoficticio://entra?u={u}", "vuelta": f"{VUE}/back.html?{q.get('q', '')}&u={u}"}[d]
        if q.get("lento") and r in ("/ir", "/envia"): time.sleep(17)   # Chrome olvida el toque a los 15 s
        if r in ("/r302", "/ir", "/envia"): return s.manda("", 302, Location=dest)
        if r == "/js": return s.manda(pag("Enlace", "<p>Sigue solo</p>", u) + f"<script>setTimeout(function(){{location.href={json.dumps(dest)}}},900)</script>")
        if r == "/link": return s.manda(pag("Enlace", f"<a style='{CSS}' href='{esc(dest)}'>Seguir</a>", u))
        if r == "/link302": return s.manda(pag("Enlace", f"<a style='{CSS}' href='/ir?{esc(cola)}'>Seguir</a>", u))
        if r == "/boton": return s.manda(pag("Enlace", f"<button style='{CSS}' onclick='location.href={json.dumps(esc(dest))}'>Seguir</button>", u))
        if r == "/tarde":   # Como Enable Banking: el boton de consentimiento, una espera y el salto por JavaScript
            return s.manda(pag("Enlace", f"<button style='{CSS}' onclick='setTimeout(function(){{location.href={json.dumps(esc(dest))}}},2500)'>Seguir</button>", u))
        if r == "/form": return s.manda(pag("Enlace", f"<form method=post action='/envia?{esc(cola)}'><input type=hidden name=a value=1><button style='{CSS}'>Enviar</button></form>", u))
        s.manda("nada", 404)
def es_movil(ua): return bool(re.search(r"Android|iPhone|Mobile", ua))
class HS(http.server.ThreadingHTTPServer):
    daemon_threads = True
    def handle_error(s, *a): pass
def servidor():
    c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain(f"{DIR}/ca/srv.pem", f"{DIR}/ca/srv.key"); s = HS(("127.0.0.1", 18443), H)
    s.socket = c.wrap_socket(s.socket, server_side=True, do_handshake_on_connect=False); threading.Thread(target=s.serve_forever, daemon=True).start()

# ---------- movil ----------
def diz(*a): print(f"[{time.time()-T0:6.0f}s]", *a, flush=True)
def adb(*a, t=60, raw=False):
    try: r = subprocess.run(["adb", *a], capture_output=True, timeout=t)
    except subprocess.TimeoutExpired: return b"" if raw else "TIMEOUT"
    return r.stdout if raw else (r.stdout + r.stderr).decode("utf8", "replace").strip()
def sh(c, t=60): return adb("shell", c, t=t)
def nota(k, v): notas.append((k, str(v)[:1500])); diz("--", k, "|", str(v)[:1500])
def shot(name):
    name = re.sub(r"[^\w.+-]+", "-", name)
    global n; n += 1
    try: Image.open(io.BytesIO(adb("exec-out", "screencap", "-p", raw=True))).convert("RGB").resize((432, 936)).save(f"{OUT}/{n:03d}-{name}.jpg", quality=65)
    except Exception as e: diz("sin captura", name, repr(e)[:120])
def espera(f, t=30, paso=.4):
    fin = time.time() + t
    while True:
        x = f()
        if x or time.time() > fin: return x or None
        time.sleep(paso)
EMU = {"p": None, "ss": "", "caidas": 0}
def enciende():
    EMU["p"] = subprocess.Popen([os.environ["ANDROID_HOME"] + "/emulator/emulator", "-avd", "t", "-no-window", "-no-audio", "-no-boot-anim", "-no-snapshot", "-gpu", "swiftshader_indirect", "-memory", "4096", "-cores", "4", "-change-locale", "es-ES"],
        stdout=open(f"{OUT}/emulador.log", "a"), stderr=subprocess.STDOUT)
    adb("wait-for-device", t=300)
    if not espera(lambda: sh("getprop sys.boot_completed", 10) == "1", 600, 3): raise RuntimeError("el emulador no arranca")
    adb("root"); time.sleep(3); adb("wait-for-device", t=60); firme(); entorno()
def firme():
    """El cambio de idioma reinicia el sistema justo DESPUES de decir que ha arrancado: se espera a que aguante 24 s seguidos."""
    v, k, fin = "", 0, time.time() + 400
    while k < 12:
        if time.time() > fin: raise RuntimeError("el sistema no se queda quieto")
        x = ss(); y = bool(x) and "package:" in sh("pm path android", 15) and "found" in sh("service check activity", 15) and sh("getprop sys.boot_completed", 10) == "1"
        k = k + 1 if y and x == v else 0; v = x; time.sleep(2)
def ss(): return sh("pidof system_server", 15)
def sano(): return EMU["p"].poll() is None and sh("getprop sys.boot_completed", 15) == "1" and bool(re.fullmatch(r"\d+", ss())) and ss() == EMU["ss"]
ENT = r"""
A=/data/misc/user/0/cacerts-added; mkdir -p $A; cp /data/local/tmp/@H@.0 $A/@H@.0; chown -R system:system $A; chmod 755 $A; chmod 644 $A/*; restorecon -R /data/misc/user/0 2>/dev/null
printf '127.0.0.1 localhost\n::1 ip6-localhost\n10.0.2.2 enlace.banco-ficticio.test\n10.0.2.2 app.banco-ficticio.test\n10.0.2.2 vuelta.banco-ficticio.test\n10.0.2.2 web.banco-ficticio.test\n10.0.2.2 salida.otra-ficticia.test\n' > /data/local/tmp/hosts; chcon u:object_r:system_file:s0 /data/local/tmp/hosts; chmod 644 /data/local/tmp/hosts
mount --bind /data/local/tmp/hosts /system/etc/hosts
for i in iptables ip6tables; do $i -w -I OUTPUT 1 -j REJECT; $i -w -I OUTPUT 1 -o lo -j ACCEPT; done
iptables -w -I OUTPUT 1 -d 10.0.2.0/24 -j ACCEPT
echo 'chrome --disable-fre --no-first-run --no-default-browser-check' > /data/local/tmp/chrome-command-line; chmod 644 /data/local/tmp/chrome-command-line
echo LISTO"""
def entorno():
    """Autoridad de prueba como la instalaria una persona (almacen de usuario), nombres ficticios hacia aqui y el resto de internet cerrado."""
    h = open(f"{DIR}/ca/hash").read().strip(); adb("push", f"{DIR}/ca/ca.pem", f"/data/local/tmp/{h}.0"); open("/tmp/ent.sh", "w").write(ENT.replace("@H@", h)); adb("push", "/tmp/ent.sh", "/data/local/tmp/ent.sh")
    r = sh("sh /data/local/tmp/ent.sh"); nota("entorno", r[-200:])
    if "LISTO" not in r.split(): raise RuntimeError("entorno: " + r[-300:])
    for a in ("global captive_portal_mode 0", "global private_dns_mode off", "global hide_error_dialogs 1", "global verifier_verify_adb_installs 0", "global stay_on_while_plugged_in 7"): sh("settings put " + a)
    sh(f"am set-debug-app --persistent {CH}"); sh("logcat -G 8M"); sh("input keyevent 82"); sh("input keyevent HOME"); EMU["ss"] = ss()
    nota("sistema", sh("getprop ro.build.fingerprint") + " | Android " + sh("getprop ro.build.version.release") + " | fuera: " + (sh("ping -c1 -W2 8.8.8.8 | tail -2 | head -1") or "cerrado")[:80])
def delante():
    x = sh("dumpsys activity activities | grep -E 'topResumedActivity' | head -1"); m = re.search(r" ([\w.]+)/([\w.$]+)", x); return (m.group(1), m.group(2).split(".")[-1]) if m else ("", "")
def abiertos(u): return [l.split("ABRE ", 1)[1].split(" ")[0] for l in sh("logcat -d -s FICTICIO:I").splitlines() if "ABRE " in l and re.search(r"[?&]u=" + u + r"\b", l)]
def tam(): return tuple(map(int, re.findall(r"(\d+)x(\d+)", sh("wm size"))[-1]))
def toca(veces=1):
    w, h = tam(); c = f"input tap {w//2} {int(h*.55)}"; sh(c if veces == 1 else f"{c} & sleep 0.12; {c}; wait")
def toques(u): return sum(1 for _, h, r, i in list(LOG) if h == VUE and r == "/toque" and i == u)
def toca_vuelta(u, dos=False):
    """Pulsa «Volver a Fuvy» y exige que el toque CONSTE en la pagina: volviendo por recientes, el primero se perdia en la animacion."""
    n = toques(u); w, h = tam(); c = f"input tap {w//2} {int(h*.55)}"
    for _ in range(6):
        sh(f"{c} & {c}; wait" if dos else c)
        if espera(lambda: toques(u) > n, 3): time.sleep(.6); return toques(u) - n
    raise RuntimeError("el toque no llega a la pagina de vuelta")
def nodos():
    sh("uiautomator dump /sdcard/u.xml >/dev/null 2>&1", 40); r = []
    for m in re.finditer(r"<node [^>]*>", sh("cat /sdcard/u.xml")):
        z = m.group(0); t = re.search(r' text="([^"]*)"', z); d = re.search(r' content-desc="([^"]*)"', z); b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', z)
        if b: a = list(map(int, b.groups())); r.append(((t and t.group(1)) or (d and d.group(1)) or "", (a[0] + a[2]) // 2, (a[1] + a[3]) // 2))
    return [x for x in r if x[0]]
def pulsa(rx):
    x = next(((a, b) for t, a, b in nodos() if re.fullmatch(rx, t.strip(), re.I)), None)
    if x: sh(f"input tap {x[0]} {x[1]}")
    return bool(x)

# ---------- la web de Fuvy, por el puerto de depuracion ----------
class Web:
    def __init__(s, t=60):
        s.i = 0; fin = time.time() + t; ult = ""
        while time.time() < fin:
            try:
                s.pid = sh(f"pidof {P}").split()[0]; adb("forward", "tcp:9333", f"localabstract:webview_devtools_remote_{s.pid}", t=20)
                l = json.load(urllib.request.urlopen("http://127.0.0.1:9333/json", timeout=5)); u = [x for x in l if x.get("type") == "page" and "localhost" in x["url"]][0]["webSocketDebuggerUrl"]
                s.ws = websocket.create_connection(re.sub(r"//[^/]*/", "//127.0.0.1:9333/", u), timeout=40, suppress_origin=True); return
            except Exception as e: ult = repr(e); time.sleep(1.2)
        raise RuntimeError("la web de Fuvy no contesta: " + ult)
    def ev(s, js):
        s.i += 1; s.ws.send(json.dumps({"id": s.i, "method": "Runtime.evaluate", "params": dict(expression=js, returnByValue=True, awaitPromise=True, userGesture=True)}))
        while True:
            r = json.loads(s.ws.recv())
            if r.get("id") == s.i: break
        if "error" in r or "exceptionDetails" in r.get("result", {}): raise RuntimeError(js[:80] + " -> " + json.dumps(r)[:400])
        return r["result"]["result"].get("value")
W = None
SIEMBRA = """(()=>{const d=new Date(),ym=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
localStorage.setItem('micartera_v3',JSON.stringify({fx:.92,budget:500,monthStartNet:1000,history:[],accounts:[{id:'c1',ent:'sabadell',name:'Cuenta de prueba',value:1000}],investments:[],assets:[],debts:[],fixed:[],flows:[],oneoffs:[],aportaciones:[],expenses:[],goals:[],shared:[],catOverrides:{},obAccounts:[],obLabels:{},verNotes:[],streak:0,tourSeen:true,setupHint:false,settings:{autoPrices:false,theme:'green',globito:true},lastSync:null,lastPriceSync:null,onboarded:true,_dataVer:6,trAnchor:ym}));
localStorage.setItem('_seenVersion',CONFIG.APP_VERSION);['dash','metas','gastos','fijos','inv'].forEach(i=>localStorage.setItem('_coach_'+i,'1'));localStorage.setItem('_mr'+ym,'1');location.reload()})()"""
# Solo se finge el servidor (sesion y canje). Lo que se cuenta pasa por las funciones de la app, sin cambiarlas.
CUENTA = """(()=>{if(window.__b)return 'ya';const b=window.__b={id:Math.random(),carga:performance.timeOrigin};b.limpia=function(){b.entregas=[];b.canjes=[];b.ok=[];b.err=[];b.conectado=0;b.avisos=[]};b.limpia();
cloud.session=async()=>({user:{id:'u-falso'}});cloud.bankLinks=async()=>[];
cloud.bankConfirm=async(t)=>{b.canjes.push(t.slice(-6));await new Promise(r=>setTimeout(r,250));return {aspsp_name:'CaixaBank'}};
const e=bankConfirmEmpieza;bankConfirmEmpieza=function(t){const r=e.apply(this,arguments);b.entregas.push([t.slice(-6),r]);return r};
const a=bankVueltaAdmite;bankVueltaAdmite=function(k){const r=a.apply(this,arguments);b.ok.push([k,r]);return r};
const f=bankCallbackErrorToast;bankCallbackErrorToast=function(m){b.err.push(m);return f.apply(this,arguments)};
const g=bankRenuevaLlego;bankRenuevaLlego=function(){b.conectado++;return g.apply(this,arguments)};
let ul='';setInterval(()=>{const t=[...document.querySelectorAll('.toast')].map(x=>x.innerText.trim()).join(' / ');if(t&&t!==ul)b.avisos.push(t);ul=t},120);return 'puesto'})()"""
LISTA = "!document.getElementById('mc-load')&&!!document.querySelector('.botnav-tab')"
def alfrente(pkg=P):
    if delante()[0] != P: sh(f"am start -W -n {ACT}")
    return espera(lambda: delante()[0] == P, 20)
def web():
    """La web de Fuvy, viva y contada. Si el proceso o la pagina cambiaron, se vuelve a preparar y se dice."""
    global W
    try:
        if W and W.pid == sh(f"pidof {P}") and W.ev("!!window.__b"): return W
    except Exception: pass
    alfrente(); W = Web()
    if not espera(lambda: W.ev(LISTA), 15, .7): shot("fuvy-antes-de-sembrar"); W.ev(SIEMBRA); time.sleep(3); W = Web()
    if not espera(lambda: W.ev(LISTA), 60, .7): shot("fuvy-sin-pintar"); raise RuntimeError("Fuvy no pinta: " + str(W.ev("document.body.innerText.slice(0,300)")))
    diz("fuvy", W.ev(CUENTA), W.ev("CONFIG.APP_VERSION"), W.ev("typeof (natPlugin()||{}).openBankTab")); return W
def fuvy(apk):
    global W
    W = None; i = adb("install", "-r", f"{DIR}/{apk}.apk", t=240); assert "Success" in i, i[-300:]; sh(f"pm grant {P} android.permission.POST_NOTIFICATIONS"); web()
    x = {"apk": apk, "web": W.ev("CONFIG.APP_VERSION"), "nativo": " ".join(sh(f"dumpsys package {P} | grep -E 'versionCode|versionName'").split()), "openBankTab": W.ev("typeof (natPlugin()||{}).openBankTab"), "UA": W.ev("navigator.userAgent")}
    nota("Fuvy " + apk, x); shot("fuvy-" + apk)
def banco(on=True):
    sh(f"pm set-app-links --package {BANCO} {'STATE_APPROVED' if on else 'STATE_DENIED'} app{D} ad.caixabank.es")
def ver(pkg): return " ".join(sh(f"dumpsys package {pkg} | grep -m1 versionName").split()) or "no esta"

# ---------- muestras ----------
FUERA = {"efimera": (CH, "efimera"), "incognito": (CH, "incognito")}   # pestanas que BankTab no abre: las lanza la app lanzadora
PREG = r"inc.gnito|incognito|salir de|abrir en|abrir con|open in|open with|leave|quieres abrir|continuar a|continue to"
def uid(): return "u" + secrets.token_hex(5)
def lanza(camino, url):
    """«hoy» = otro banco por la MISMA funcion de la app: ejecuta su location.href=url. «pestana» = CaixaBank."""
    if camino in FUERA:
        web(); pq, modo = FUERA[camino]; sh(f"am start -n {LZ}/test.ficticio.Lanzador -d '{url}' --es paquete {pq} --es modo {modo}"); return
    web().ev(f"void bancoAbre({json.dumps('BBVA' if camino == 'hoy' else 'CaixaBank')},{json.dumps(url)})")
def limpia(nav):
    sh("input keyevent HOME")
    for x in nav if isinstance(nav, tuple) else (nav,): sh(f"am force-stop {x}")
    alfrente(); web()
def apunta(fila):
    MU.append(fila); diz("MUESTRA", json.dumps(fila, ensure_ascii=False)); open(f"{OUT}/muestras.jsonl", "a").write(json.dumps(fila, ensure_ascii=False) + "\n")
def repite(grupo, caso, camino, rep, f):
    """Una muestra vale si el emulador sigue siendo el mismo al acabar. Si se cayo, se anota NULA y se repite."""
    for intento in range(1, 5):
        try:
            if not sano(): raise RuntimeError("emulador caido antes de empezar")
            r = f(); s = sano()
        except Exception as e:
            r = {"res": "NULA", "por": repr(e)[:300]}; s = False; traceback.print_exc(limit=2)
        if not s: r = {"res": "NULA", "por": r.get("por") or "el emulador se cayo durante la muestra", "era": r.get("res")}
        r = dict(grupo=grupo, caso=caso, camino=camino, rep=rep, intento=intento, t=round(time.time() - T0), **r); apunta(r)
        if r["res"] != "NULA": return
        shot(f"nula-{caso}-{camino}")
        if not sano():
            EMU["caidas"] += 1; nota("emulador caido", EMU["caidas"])
            if not (EMU["p"].poll() is None and espera(lambda: sh("getprop sys.boot_completed", 10) == "1" and ss(), 60, 3)):
                try: EMU["p"].kill(); EMU["p"].wait(30)
                except Exception: pass
                enciende()
            else: adb("root"); time.sleep(3); adb("wait-for-device", t=60); entorno()
            globals()["W"] = None; continua()
continua = lambda: None
GESTO = ("link", "link302", "boton", "form", "link302lento", "formlento")
def salto(camino, k, d, navs):
    u = uid(); limpia(navs); lento = k.endswith("lento"); lanza(camino, f"{ENL}/{k.replace('lento', '')}?u={u}&d={d}" + ("&lento=1" if lento else "")); f = {"u": u}
    if k in GESTO:
        if not espera(lambda: visto(ENL, "/listo", u), 45): shot(f"no-carga-{k}-{camino}"); raise RuntimeError("la pagina de partida no llega a pintarse: " + str([x[0] for x in nodos()][:12]))
        f["en"] = "/".join(delante()); toca()
        if not espera(lambda: visto(ENL, "/toque", u), 10): raise RuntimeError("el toque no llega a la pagina")
    elif k == "js" and not espera(lambda: visto(ENL, "/listo", u), 45): raise RuntimeError("la pagina de partida no llega a pintarse")
    # Salta si la app ficticia apunta ESTE enlace. Se queda si su web se pinta en el navegador y la app no aparece en los 5 s siguientes.
    fin = lambda: BANCO in abiertos(u) or visto(APP, "/listo", u); espera(fin, (30 if lento else 9 if d == "propio" else 14))
    if not fin():
        x = [z[0][:90] for z in nodos()]
        if re.search(PREG, " ".join(x), re.I) and not fin():
            f["pregunta"] = x[:12]; shot(f"pregunta-{k}-{d}-{camino}"); f["pulso"] = contesta(False); espera(fin, 12)
        elif d != "propio": espera(fin, 25)
    salta = BANCO in abiertos(u) or bool(espera(lambda: BANCO in abiertos(u), 5))
    f["web_en_navegador"] = visto(APP, "/listo", u); f["aislada"] = not CON.get(u, False); f["delante"] = "/".join(delante())
    if salta: f["res"] = "salta"
    elif "pregunta" in f: f["res"] = "pregunta (al decir que no, " + ("sigue en la web)" if f["web_en_navegador"] else "no sigue)")
    elif d == "propio" or f["web_en_navegador"]: f["res"] = "se queda" if delante()[0] in (navs if isinstance(navs, tuple) else (navs,)) else "otro"
    else: f["res"] = "nada"
    if f["res"] in ("nada", "otro") or d == "propio" and not salta: f["pantalla"] = [x[0][:80] for x in nodos()][:14]
    if not any(m.get("caso") == k + ":" + d and m["camino"] == camino and m["res"] == f["res"] for m in MU) or f["res"] in ("nada", "otro"): shot(f"{k}-{d}-{camino}-{f['res'].replace(' ', '-')}")
    return f

def token(): return "".join(secrets.choice(string.ascii_letters + string.digits + "-_") for _ in range(43))
def estado():
    x = web().ev("(()=>{const b=window.__b;return {id:b.id,entregas:b.entregas,canjes:b.canjes,admite:b.ok,err:b.err,conectado:b.conectado,avisos:b.avisos,marca:localStorage.getItem('mc_bk_pend'),candado:_bankConnectBusy===null}})()")
    x["pendiente"] = "pending" in sh(f"cat /data/data/{P}/shared_prefs/micartera_goto.xml"); return x
def llego(): e = estado(); return len(e["entregas"]) + len(e["err"]) + (0 if e["entregas"] else sum(1 for k, _ in e["admite"] if k == "ok"))
def quieto(t=2.5):
    time.sleep(t); return estado()
def sale(camino, k, q, navs, marca=0, limpio=True):
    """Lo que hace la app al conectar: apunta la marca y abre el banco."""
    u = uid()
    if limpio: limpia(navs)
    alfrente(); web().ev(f"bankVueltaAbre('u-falso',Date.now()-{marca})"); lanza(camino, f"{ENL}/{k}?" + urllib.parse.urlencode({"u": u, "d": "vuelta", "q": q})); 
    if k in GESTO:
        if not espera(lambda: visto(ENL, "/listo", u), 45): raise RuntimeError("la pagina de partida no llega a pintarse")
        toca()
        if not espera(lambda: visto(ENL, "/toque", u), 10): raise RuntimeError("el toque no llega a la pagina")
    if not espera(lambda: visto(VUE, "/back.html", u), 40): shot("sin-back"); raise RuntimeError("no llega a la pagina de vuelta")
    return u
def acaba(u, antes=0):
    """Espera la vuelta sola; si no llega en 8 s, pulsa el boton. -> como volvio"""
    v = lambda: delante()[0] == P and llego() > antes
    if espera(v, 8): return "sola"
    shot("no-vuelve-sola"); p = [x[0][:80] for x in nodos()][:10]
    if contesta(True) and espera(v, 10): return "aceptando un aviso"
    toca()
    if espera(v, 10): return "con el boton"
    return "NO VUELVE " + str(p)
AVISO = []
def contesta(si):
    """Un aviso del navegador antes de salir a otra app: se apunta lo que dice y se pulsa Si o No. Por el identificador del boton; si no, por el texto."""
    nodos(); x = sh("cat /sdcard/u.xml"); AVISO[:] = [z for z in re.findall(r' text="([^"]+)"', x)][:14]; ids = r"(positive_button|:id/button1)" if si else r"(negative_button|:id/button2)"
    for m in re.finditer(r"<node [^>]*>", x):
        z = m.group(0); b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', z)
        if b and re.search(r'resource-id="[^"]*' + ids + '"', z): a = list(map(int, b.groups())); sh(f"input tap {(a[0]+a[2])//2} {(a[1]+a[3])//2}"); return True
    return bool(re.search(PREG, " ".join(AVISO), re.I)) and pulsa(r"(salir.*|abandonar.*|abrir.*|continuar.*|aceptar|leave|open|continue)" if si else r"(quedarse|quedarme|cancelar|permanecer.*|stay|cancel|no|ahora no|not now)")
def cambia(pkg):
    """Por recientes: dos veces el boton, que es volver a la tarea anterior; si no, la tarjeta del centro."""
    for i in range(3):
        sh("input keyevent KEYCODE_APP_SWITCH"); time.sleep(1.3)
        if i < 2: sh("input keyevent KEYCODE_APP_SWITCH")
        else: w, h = tam(); sh(f"input tap {w//2} {h//2}")
        if espera(lambda: delante()[0] == pkg, 5): return True
        shot("recientes"); sh("input keyevent HOME"); time.sleep(.8)
    return False
def bien(e, id0, canjes, conectado, err=0): return e["id"] == id0 and len(e["canjes"]) == canjes and e["conectado"] == conectado and len(e["err"]) == err and not e["pendiente"] and e["candado"]
def resume(e): return {k: v for k, v in e.items() if k not in ("id", "marca")}
def reintenta(camino, navs, id0):
    """Otro intento entero detras: tiene que conectar una vez."""
    web().ev("window.__b.limpia()"); u = sale(camino, "link302", "confirm=" + token(), navs, limpio=False); c = acaba(u); e = quieto(); return c, bien(e, id0, 1, 1), e
def vuelta(tipo, camino, navs):
    limpia(navs); w = web(); w.ev("window.__b.limpia()"); id0 = w.ev("window.__b.id"); tok = "confirm=" + token(); f = {}; nav = navs if isinstance(navs, str) else navs[0]
    enNav = lambda: delante()[0] in ((navs,) if isinstance(navs, str) else navs)
    if tipo in ("auto-302", "auto-toque", "auto-form", "ok1"):
        u = sale(camino, {"auto-302": "r302", "auto-form": "form"}.get(tipo, "link302"), "ok=1" if tipo == "ok1" else tok, navs); f["volvio"] = acaba(u); e = quieto()
        va = bien(e, id0, 0 if tipo == "ok1" else 1, 1)
    elif tipo in ("boton", "doble", "recientes-despues", "recientes-antes"):
        u = sale(camino, "link302", "sin=1&" + tok, navs)
        if not espera(lambda: visto(VUE, "/listo", u), 20): raise RuntimeError("la pagina de vuelta no se pinta")
        if tipo == "recientes-antes":
            f["a_fuvy"] = cambia(P); a = quieto(1.5); f["antes"] = [len(a["entregas"]), len(a["canjes"])]; f["a_navegador"] = cambia(delante()[0] if enNav() else nav)
            if not (f["a_fuvy"] and f["a_navegador"]): raise RuntimeError("recientes no cambia de tarea")
        f["toques"] = toca_vuelta(u, tipo == "doble"); f["volvio"] = "con el boton" if espera(lambda: delante()[0] == P and llego(), 8) else "boton y aceptar un aviso" if contesta(True) and espera(lambda: delante()[0] == P and llego(), 12) else "NO VUELVE"; e = quieto()
        va = bien(e, id0, 1, 1) and f.get("antes", [0, 0]) == [0, 0]
        if tipo == "recientes-despues":
            f["a_navegador"] = cambia(nav); f["primera"] = [len(e["entregas"]), len(e["canjes"])]
            if f["a_navegador"]:
                f["toques2"] = toca_vuelta(u); f["segunda_llega"] = bool(espera(lambda: delante()[0] == P and len(estado()["entregas"]) > 1, 12)); e = quieto(); va = va and bien(e, id0, 1, 1)
            else: f["segunda_llega"] = "la pestana ya no esta en recientes"
    elif tipo == "cancela":
        u = sale(camino, "link302", tok, navs)
        if espera(lambda: delante()[0] == P and llego(), 8): return {"res": "no pregunta", "volvio": "sola", **resume(quieto())}
        shot(f"aviso-vuelta-{camino}"); f["pulsa_no"] = contesta(False); f["dice"] = list(AVISO); time.sleep(2); f["sigue_en"] = "/".join(delante()); shot(f"tras-cancelar-{camino}")
        e = quieto(1); a = bien(e, id0, 0, 0); f["mirar_no_cambia_de_app"] = "/".join(delante()) == f["sigue_en"]
        toca(); f["volvio"] = "sin aviso" if espera(lambda: delante()[0] == P and llego(), 6) else "aceptando un aviso" if contesta(True) and espera(lambda: delante()[0] == P and llego(), 12) else "NO VUELVE"
        e = quieto(); f["cancelar_no_aplica"] = a; va = a and bien(e, id0, 1, 1)
    elif tipo in ("atras", "equis"):
        u = uid(); w.ev("bankVueltaAbre('u-falso',Date.now())"); lanza(camino, f"{ENL}/link?u={u}&d=app")
        if not espera(lambda: visto(ENL, "/listo", u), 45): raise RuntimeError("la pagina de partida no se pinta")
        if tipo == "equis":
            if not pulsa(r"cerrar( pesta.a)?|close( tab)?"): raise RuntimeError("no encuentro la X: " + str([x[0] for x in nodos()][:10]))
        else: sh("input keyevent 4")
        f["cae_en"] = delante()[0] if espera(lambda: delante()[0] == P, 6) else "/".join(delante()); alfrente(); e = quieto(1.5); a = bien(e, id0, 0, 0)
        f["volvio"], b, e = reintenta(camino, navs, id0); f["a_medias_no_aplica"], f["repetir_conecta"] = a, b; va = a and b
    else:
        q, marca = {"cancelada": ("msg=error", 0), "caducada": ("msg=caducado", 0), "marca-caducada": (tok, 2 * 3600 * 1000)}[tipo]
        u = sale(camino, "link302", q, navs, marca); f["volvio"] = acaba(u); e = quieto(); a = bien(e, id0, 0, 0, 0 if tipo == "marca-caducada" else 1); f["primera"] = resume(e)
        f["reintento"], b, e = reintenta(camino, navs, id0); f["no_aplica"], f["repetir_conecta"] = a, b; va = a and b
    if f["volvio"].startswith("NO") or not va: shot(f"{tipo}-{camino}-raro")
    if AVISO: f["aviso"] = list(AVISO); AVISO.clear()
    f.update(res="bien" if va else "MAL", **resume(e)); return f
def predeterminado(pkg):
    r = sh(f"cmd role add-role-holder --user 0 android.app.role.BROWSER {pkg}"); x = sh(f"cmd package resolve-activity --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d {ENL}/x").splitlines()[-1:]; nota("predeterminado " + pkg, (r, x)); return bool(x) and pkg in x[0]
def calienta(nav, camino):
    """Primera vez del navegador: fuera sus bienvenidas, hasta que una pagina se pinta de verdad."""
    u = uid(); limpia(nav); lanza(camino, f"{ENL}/link?u={u}&d=app")
    for i in range(14):
        if espera(lambda: visto(ENL, "/listo", u), 8): nota(f"{nav} por {camino}", f"pinta la pagina de prueba en {'/'.join(delante())} tras {i} pantallas de bienvenida"); shot(f"listo-{nav.split('.')[-1]}-{camino}"); sh("input keyevent HOME"); return True
        l = [x[0] for x in nodos()]; shot(f"bienvenida-{nav.split('.')[-1]}-{i}"); diz("bienvenida", delante(), l[:14])
        pulsa(r"(usar|continuar) sin (una )?cuenta|use without an account|no,? gracias|no thanks|not now|ahora no|omitir|skip.*|aceptar y continuar|accept.*|continuar|continue|siguiente|next|entendido|got it|m.s tarde|maybe later|no permitir|don.t allow|set later|.*without.*|dismiss|descartar")
        if delante()[0] == P: lanza(camino, f"{ENL}/link?u={u}&d=app")
    nota(f"{nav} por {camino}", "NO PINTA la pagina de prueba"); return False
def control():
    """Sin esto nada vale: con un enlace normal, el sistema abre la app ficticia; y la vuelta micartera:// llega a Fuvy y se consume."""
    banco(); u = uid(); sh("input keyevent HOME"); sh(f"am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d '{APP}/entra?u={u}'"); a = bool(espera(lambda: BANCO in abiertos(u), 15))
    nota("CONTROL enlace normal del sistema abre la app ficticia", f"{a} | " + " ".join(sh(f"pm get-app-links {BANCO}").split())); shot("control-app-ficticia")
    web().ev("window.__b.limpia();bankVueltaAbre('u-falso',Date.now())"); sh("input keyevent HOME"); nota("Fuvy se oculta al salir", espera(lambda: W.ev("document.visibilityState") == "hidden", 20)); sh("am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'micartera://bank?ok=1'"); b = espera(lambda: estado()["conectado"], 15); nota("CONTROL micartera://bank llega a Fuvy", str(b) + " | " + json.dumps(estado(), ensure_ascii=False))
    if not a or b != 1: raise RuntimeError("CONTROL en rojo: nada de lo que sigue valdria")

CASOS = [("r302", "app"), ("link302", "app"), ("form", "app"), ("link302lento", "app"), ("formlento", "app"), ("link", "app"), ("boton", "app"), ("js", "app"), ("js", "propio"), ("link", "propio")]
def tanda(grupo, casos, navs, caminos=("hoy", "pestana")):
    for rep in range(1, REPS + 1):
        for k, d in casos:
            for c in caminos: repite(grupo, f"{k}:{d}", c, rep, lambda: salto(c, k, d, navs[c]))
def tandav(grupo, tipos, navs, caminos=("hoy", "pestana")):
    for rep in range(1, REPS + 1):
        for t in tipos:
            for c in caminos:
                if t == "equis" and c == "hoy": continue
                repite(grupo, t, c, rep, lambda: vuelta(t, c, navs[c]))
def base():
    global continua
    servidor(); enciende(); i = adb("install", f"{DIR}/banco.apk"); assert "Success" in i, i
    nota("Chrome", ver(CH)); nota("WebView", ver("com.google.android.webview")); sh(f"pm grant {CH} android.permission.POST_NOTIFICATIONS"); fuvy("nueva"); control()
    if W.ev("typeof natPlugin().openBankTab") != "function": raise RuntimeError("la APK nueva no trae openBankTab")
    predeterminado(CH); 
    for c in ("hoy", "pestana"):
        if not calienta(CH, c): raise RuntimeError("Chrome no pinta la web de prueba")
    open(f"{OUT}/CONTROL", "w").write("ok")
CHS = {"hoy": CH, "pestana": CH}
def saltos(): tanda("chrome", CASOS[:5], CHS); resumen(); open(f"{OUT}/PRIMERO", "w").write("ok"); tanda("chrome", CASOS[5:], CHS)
def vueltas(): tandav("chrome", ["auto-302", "auto-toque", "auto-form", "boton", "doble", "ok1", "recientes-despues", "recientes-antes", "atras", "equis", "cancelada", "caducada", "marca-caducada"], CHS)
def recientes(): tandav("recientes", ["recientes-antes", "recientes-despues", "doble"], CHS)
TRES = [("r302", "app"), ("link302", "app"), ("form", "app")]
def recibe(camino):
    """Con un navegador que no abre pestanas: los dos caminos le dan el mismo enlace. Sin ninguno: los dos se quedan en Fuvy."""
    u = uid(); sh("input keyevent HOME"); alfrente(); web(); lanza(camino, f"{ENL}/r302?u={u}&d=app"); x = espera(lambda: abiertos(u), 8) or []
    return {"res": "abre " + x[0] if x else "no abre nada", "veces": len(x), "delante": "/".join(delante()), "viva": web().ev("!!window.__b")}
def otros():
    i = adb("install", f"{DIR}/brave.apk", t=400); nota("Brave", i[-120:] + " " + ver(BR)); sh(f"pm grant {BR} android.permission.POST_NOTIFICATIONS")
    if "Success" in i:
        if predeterminado(BR) and calienta(BR, "hoy") and calienta(CH, "pestana"):
            m = {"hoy": (BR, CH), "pestana": (CH, BR)}; tanda("brave-pred+chrome", TRES, m); tandav("brave-pred+chrome", ["auto-toque"], m)
        nota("Chrome apagado", sh(f"pm disable-user --user 0 {CH}"))
        if predeterminado(BR) and calienta(BR, "hoy") and calienta(BR, "pestana"):
            m = {"hoy": BR, "pestana": BR}; tanda("solo-brave", TRES, m); tandav("solo-brave", ["auto-toque"], m)
        nota("Brave fuera", adb("uninstall", BR))
    sh(f"pm disable-user --user 0 {CH}"); nota("navegador sin pestanas", adb("install", f"{DIR}/nav.apk")); predeterminado(NAV)
    for r in range(1, 4):
        for c in ("hoy", "pestana"): repite("navegador-sin-pestanas", "r302:app", c, r, lambda: recibe(c))
    nota("ningun navegador", adb("uninstall", NAV))
    for r in range(1, 4):
        for c in ("hoy", "pestana"): repite("sin-navegador", "r302:app", c, r, lambda: recibe(c))
    sh(f"pm enable {CH}"); predeterminado(CH); fuvy("anterior")
    if calienta(CH, "pestana"): tanda("apk-anterior", TRES, CHS, ("pestana",)); tandav("apk-anterior", ["auto-toque"], CHS, ("pestana",))
def salidas():
    """La pestana efimera, contra el enlace de hoy y la de BankTab, en la misma maquina."""
    r = adb("install", f"{DIR}/lanza.apk"); assert "Success" in r, r; cs = dict(CHS); time.sleep(35)   # la galleta de las visitas anteriores tarda en guardarse
    if calienta(CH, "efimera"): cs["efimera"] = CH
    nota("servicios de pestanas", sh("logcat -d -s FICTICIO:I | grep -E 'PESTANAS|LANZA' | tail -4"))
    tanda("salidas", [("link302", "app"), ("form", "app")], cs, tuple(cs))
    if "efimera" in cs: tandav("salidas", ["auto-toque", "boton", "cancela", "doble"], cs, ("efimera",))
    resumen(); open(f"{OUT}/PRIMERO", "w").write("ok")
    tanda("salidas", [("r302", "app"), ("link302lento", "app"), ("formlento", "app"), ("link", "app"), ("boton", "app"), ("js", "app"), ("link", "propio")], cs, tuple(cs))
    if "efimera" in cs: tandav("salidas", ["auto-302", "auto-form", "ok1", "recientes-despues", "recientes-antes", "atras", "equis", "cancelada", "caducada", "marca-caducada"], cs, ("efimera",))
    if calienta(CH, "incognito"): tanda("salidas", [("link302", "app"), ("form", "app")], {"incognito": CH}, ("incognito",))
def aislada():
    """Prueba de que la efimera lo es de verdad: su primera peticion llega SIN la galleta que si traen las otras dos."""
    r = adb("install", f"{DIR}/lanza.apk"); assert "Success" in r, r; time.sleep(35); cs = dict(CHS, efimera=CH)
    if not calienta(CH, "efimera"): raise RuntimeError("la efimera no pinta")
    if calienta(CH, "incognito"): cs["incognito"] = CH
    tanda("aislada", [("link302", "app"), ("form", "app"), ("r302", "app")], cs, tuple(cs)); resumen(); open(f"{OUT}/PRIMERO", "w").write("ok")
def ajuste():
    """Lo que hace la persona en Ajustes > CaixaBankNow > Abrir de forma predeterminada > quitar «Abrir enlaces admitidos» (Android 12 o mas). Antes y despues, en la misma maquina."""
    pon = lambda si: (sh(f"pm set-app-links-allowed --user 0 --package {BANCO} {'true' if si else 'false'}"), " ".join(sh(f"pm get-app-links --user 0 {BANCO}").split()))
    nota("ajuste puesto (como viene)", pon(True)); tanda("ajuste-puesto", TRES, CHS)
    nota("ajuste QUITADO", pon(False))
    u = uid(); sh("input keyevent HOME"); sh(f"am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d '{APP}/entra?u={u}'"); nota("con el ajuste quitado, el enlace normal abre la app (debe ser False)", bool(espera(lambda: BANCO in abiertos(u), 12)))
    tanda("ajuste-quitado", TRES, CHS); resumen(); open(f"{OUT}/PRIMERO", "w").write("ok")
    tanda("ajuste-quitado", [("link", "app"), ("boton", "app"), ("js", "app"), ("link", "propio"), ("js", "propio")], CHS); tandav("ajuste-quitado", ["auto-toque", "auto-form", "boton"], CHS)
    nota("ajuste repuesto", pon(True)); tanda("ajuste-repuesto", TRES[1:2], CHS)
# ---------- «Sitio para ordenador» ----------
def ua_de(u, h=SAL, r=None):
    x = [v for (hh, rr, uu), v in UAS.items() if hh == h and uu == u and rr not in ("/listo", "/toque") and (r is None or rr == r)]
    return x[-1][-1] if x else ""
def listos(u, h): return sum(1 for _, hh, r, i in list(LOG) if hh == h and r == "/listo" and i == u)
def barra():
    sh("uiautomator dump /sdcard/u.xml >/dev/null 2>&1", 40); m = re.search(r'text="([^"]*)" resource-id="[^"]*:id/url_bar"', sh("cat /sdcard/u.xml")); return m.group(1)[:90] if m else ""
def menu_ordenador():
    """La persona: tres puntos > «Sitio para ordenador». Devuelve el texto de la opcion que ha tocado."""
    sh("uiautomator dump /sdcard/u.xml >/dev/null 2>&1", 40); x = sh("cat /sdcard/u.xml"); caja = None
    for m in re.finditer(r"<node [^>]*>", x):
        if re.search(r'resource-id="[^"]*:id/menu_button"', m.group(0)): caja = list(map(int, re.findall(r"\d+", re.search(r'bounds="([^"]*)"', m.group(0)).group(1))))
    w, h = tam()
    if caja: sh(f"input tap {(caja[0]+caja[2])//2} {(caja[1]+caja[3])//2}")
    else: sh("input keyevent 82")
    time.sleep(1.5)
    for i in range(4):
        l = nodos(); o = next((z for z in l if re.search(r"(ordenador|escritorio|computadora|desktop)", z[0], re.I) and len(z[0]) < 60), None)
        if o:
            if not MENU: shot("menu-de-chrome")
            MENU.add(o[0]); sh(f"input tap {o[1]} {o[2]}"); return o[0]
        sh(f"input swipe {int(w*.7)} {int(h*.7)} {int(w*.7)} {int(h*.3)} 300"); time.sleep(.8)
    shot("menu-sin-opcion"); raise RuntimeError("no encuentro «Sitio para ordenador» en el menu: " + str([z[0] for z in l][:30]))
MENU = set()
def pon_modo(u, h, ordenador):
    """Deja la pagina que esta delante en ordenador o en movil, y lo comprueba en la identificacion que recibe el servidor."""
    for _ in range(3):
        if (not es_movil(ua_de(u, h))) == ordenador: return
        n = listos(u, h); menu_ordenador()
        espera(lambda: listos(u, h) > n and (not es_movil(ua_de(u, h))) == ordenador, 15); time.sleep(1)
    shot("modo-no-cambia"); raise RuntimeError("el modo no cambia: " + ua_de(u, h)[:120])
def abre_chrome(url): sh(f"am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -p {CH} -d '{url}'")
def saltados(): return [l.split("ABRE ", 1)[1].split(" ", 1)[1] for l in sh("logcat -d -s FICTICIO:I").splitlines() if "ABRE " + BANCO in l]
def ordena(modo, camino, k, d):
    """modo: movil | salida (ordenador puesto en la web de salida, otro dominio) | banco (puesto antes en la web del banco) | ambos. Ajuste de enlaces de la app: el de fabrica."""
    limpia(CH); f = {"modo": modo}
    if modo in ("banco", "ambos") and (d != "real" or not REAL["puesto"]):
        if d == "real":
            abre_chrome("https://ad.caixabank.es/"); time.sleep(6); f["antes"] = "/".join(delante()) + " " + barra(); shot("real-portada"); menu_ordenador(); time.sleep(5); shot("real-portada-ordenador"); REAL["puesto"] = True
        else:
            v = uid(); abre_chrome(f"{WEB}/entra?u={v}")
            if not espera(lambda: visto(WEB, "/listo", v), 45): raise RuntimeError("la web del banco no se pinta")
            pon_modo(v, WEB, True)
        alfrente(); web()
    u = f["u"] = uid(); lanza(camino, f"{SAL}/{k}?u={u}&d={d}")
    if not espera(lambda: visto(SAL, "/listo", u), 45): shot("no-carga"); raise RuntimeError("la pagina de partida no se pinta")
    if camino == "hoy" and k != "js": pon_modo(u, SAL, modo in ("salida", "ambos"))
    f["salida_en"] = "movil" if es_movil(ua_de(u)) else "ordenador"; antes = len(saltados())
    if k != "js":
        toca()
        if not espera(lambda: visto(SAL, "/toque", u), 10): raise RuntimeError("el toque no llega a la pagina")
    fin = lambda: len(saltados()) > antes or visto(WEB, "/listo", u); espera(fin, 12); time.sleep(4); s = saltados()[antes:]
    f["salto_por"] = [z[:70] for z in s]; f["web"] = visto(WEB, "/listo", u); a = ua_de(u, APP, "/ad"); f["ad_recibe"] = ("movil" if es_movil(a) else "ordenador") if a else "no le llega nada"; f["delante"] = "/".join(delante())
    if s: f["res"] = "salta por " + ("esquema propio" if not s[0].startswith("https") else "enlace verificado")
    elif f["web"]: f["res"] = "se queda en la web"
    else: f["barra"] = barra(); f["pantalla"] = [z[0][:80] for z in nodos()][:12]; f["res"] = "se queda: " + re.sub(r"[/?].*", "", f["barra"].replace("https://", "")) if delante()[0] == CH else "otro"
    if not any(m.get("caso") == f"{k}:{d}" and m["camino"] == f"{camino} {modo}" and m["res"] == f["res"] for m in MU): shot(f"{k}-{d}-{camino}-{modo}-{f['res'][:40]}")
    if s and modo == "movil" and d == "ad" and camino == "hoy":   # Lo que ve al volver a Chrome a mano
        sh(f"am start -n {CH}/com.google.android.apps.chrome.Main"); time.sleep(3); f["al_volver"] = barra(); any(m.get("al_volver") for m in MU) or shot("al-volver-a-chrome")
    return f
REAL = {"puesto": False}
def bloque(casos, reps=3):
    for rep in range(1, reps + 1):
        for modo, camino, k, d in casos: repite("ordenador", f"{k}:{d}", f"{camino} {modo}", rep, lambda: ordena(modo, camino, k, d))
    resumen()
def ordenador():
    banco(); nota("ajuste de enlaces, el de fabrica", " ".join(sh(f"pm get-app-links --user 0 {BANCO}").split())[-420:])
    # El orden importa: Chrome puede guardar el modo por sitio. Primero lo que va en movil, luego lo que toca la salida y al final lo que toca el banco.
    bloque([("movil", "pestana", "js", "propio"), ("movil", "pestana", "boton", "propio"), ("movil", "pestana", "tarde", "ad")], 2)
    bloque([("movil", "hoy", "tarde", "ad"), ("salida", "hoy", "tarde", "ad")])
    bloque([("salida", "hoy", "boton", "propio")], 2)
    bloque([("banco", "hoy", "tarde", "ad"), ("ambos", "hoy", "tarde", "ad")])
    import socket; ips = sorted({x[4][0] for x in socket.getaddrinfo("ad.caixabank.es", 443, socket.AF_INET, socket.SOCK_STREAM)})
    for ip in ips: sh(f"iptables -w -I OUTPUT 1 -p tcp --dport 443 -d {ip} -j ACCEPT")
    banco(); nota("abierto solo hacia ad.caixabank.es", len(ips))   # www.caixabank.es sigue cerrado: basta con ver que Chrome va hacia alli
    bloque([("salida", "hoy", "tarde", "real")], 1); bloque([("ambos", "hoy", "tarde", "real")], 2)
    nota("la opcion del menu se llama", sorted(MENU))
def web_banco(ordenador):
    """La persona abre ANTES la web del banco (otro subdominio que el de los enlaces) y la deja en ordenador o en movil."""
    v = uid(); abre_chrome(f"{WEB}/entra?u={v}")
    if not espera(lambda: visto(WEB, "/listo", v), 45): raise RuntimeError("la web del banco no se pinta")
    pon_modo(v, WEB, ordenador)
def quita(modo):
    """Con «Abrir enlaces» QUITADO. antes = ordenador puesto en la web del banco antes de conectar; despues = salta la app, vuelve a Chrome y lo pone en la pagina que se encuentra."""
    limpia(CH); web_banco(modo == "antes"); alfrente(); web()
    if modo != "despues": return ordena("salida" if modo == "salida" else "movil", "hoy", "tarde", "ad")
    f = ordena("movil", "hoy", "tarde", "ad"); f["modo"] = modo; f["primero"] = f["res"]; u = f["u"]; n = len(saltados())
    sh(f"am start -n {CH}/com.google.android.apps.chrome.Main"); time.sleep(3); f["vuelve_a"] = barra(); menu_ordenador()
    espera(lambda: len(saltados()) > n or visto(WEB, "/listo", u), 15); time.sleep(4); f["ad_luego"] = "movil" if es_movil(ua_de(u, APP, "/ad")) else "ordenador"; f["barra"] = barra()
    f["res"] = "vuelve a saltar" if len(saltados()) > n else "se queda en la web" if visto(WEB, "/listo", u) else "otro"; shot(f"despues-{f['res']}"); return f
def quitado():
    """«Sitio para ordenador» con el ajuste de enlaces de la app QUITADO («En el navegador»): lo que se hizo en un movil de verdad."""
    banco(); nota("ajuste de enlaces QUITADO", (sh(f"pm set-app-links-allowed --user 0 --package {BANCO} false"), " ".join(sh(f"pm get-app-links --user 0 {BANCO}").split())[-300:]))
    for rep in range(1, 4):
        for modo in ("antes", "movil", "salida", "despues"): repite("quitado", "tarde:ad", modo, rep, lambda: quita(modo))
    resumen()
    import socket; ips = sorted({x[4][0] for x in socket.getaddrinfo("ad.caixabank.es", 443, socket.AF_INET, socket.SOCK_STREAM)})
    for ip in ips: sh(f"iptables -w -I OUTPUT 1 -p tcp --dport 443 -d {ip} -j ACCEPT")
    nota("abierto solo hacia ad.caixabank.es", len(ips)); repite("quitado", "tarde:real", "movil", 1, lambda: ordena("movil", "hoy", "tarde", "real"))
    for rep in (1, 2): repite("quitado", "tarde:real", "banco", rep, lambda: ordena("banco", "hoy", "tarde", "real"))
    nota("la opcion del menu se llama", sorted(MENU))
def resumen():
    tab = {}
    for m in MU:
        if m["res"] != "NULA": tab.setdefault((m["grupo"], m["caso"], m["camino"]), []).append(m["res"] + (" (" + m["volvio"][:12] + ")" if m.get("volvio") else "") + ((" [sin galleta]" if m["aislada"] else " [con galleta]") if m["grupo"] in ("aislada", "salidas") and "aislada" in m else ""))
    t = "\n".join(f"{k}: {v}" for k, v in notas) + f"\n\nnulas: {sum(m['res'] == 'NULA' for m in MU)} | caidas del emulador: {EMU['caidas']}\n" + "\n".join(" | ".join(k) + " | " + ", ".join(f"{x} {v.count(x)}/{len(v)}" for x in sorted(set(v))) for k, v in tab.items())
    open(f"{OUT}/RESUMEN.txt", "w").write(t); open(f"{OUT}/servidor.jsonl", "w").write("\n".join(map(json.dumps, LOG))); return t
mal = 0
try: base(); globals()[GRUPO]()
except BaseException as e: traceback.print_exc(); nota("GUION ROTO", repr(e)[:500]); shot("roto"); mal = 1
t = resumen()
try: open(f"{OUT}/logcat.txt", "w").write("\n".join(l for l in adb("logcat", "-d", t=90).splitlines() if re.search(r"FICTICIO|START u0|cr_|AndroidRuntime|FATAL|ExternalNav", l))[-600000:])
except Exception: pass
print("\n" + t); sys.exit(mal)
