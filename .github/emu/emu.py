"""Corta la red en la actualizacion web de la APK, en un emulador. Uso: emu.py <caso1|caso2|caso3> <salida> <carpeta con apk, bundles y ca>
La APK es la publicada, sin tocar. Lo unico falso es a donde llega juanjoavila.github.io: a este servidor."""
import base64, glob, hashlib, http.server, io, json, os, re, socket, ssl, struct, subprocess, sys, threading, time, traceback, urllib.parse, urllib.request, zipfile
import websocket
from PIL import Image
CASO, OUT, DIR = sys.argv[1:4]
P = "com.micartera.app"; D = f"/data/data/{P}"; T0 = time.time()
res, n = [], 0

# ---------- bundles ----------
class Bundle:
    def __init__(s, k):
        s.k = k; s.data = open(f"{DIR}/{k}.zip", "rb").read(); s.vj = open(f"{DIR}/{k}-version.json", "rb").read()
        s.ver = json.loads(s.vj)["version"]; s.sha = hashlib.sha256(s.data).hexdigest(); assert s.sha == json.loads(s.vj)["checksum"], k
        z = zipfile.ZipFile(io.BytesIO(s.data)); s.files = {i.filename: hashlib.sha256(z.read(i)).hexdigest() for i in z.infolist() if not i.is_dir()}
        s.entrega = z.read("beta-delivery.json"); h = z.read("index.html").decode("utf8")
        # Las piezas que la app pide aparte al abrir una pantalla, con el nombre que dejan puesto.
        s.trozos = sorted(set(re.findall(r'"([\w-]+\.js)"\s*,\s*(?:comp:\s*)?"([A-Za-z_]\w*)"', h)) & {(a, b) for a, b in re.findall(r'"([\w-]+\.js)"\s*,\s*(?:comp:\s*)?"([A-Za-z_]\w*)"', h) if a in s.files})
B = {k: Bundle(k) for k in ("cand",)}
print({k: (b.ver, b.sha[:12], len(b.data), len(b.files), len(b.trozos)) for k, b in B.items()}, flush=True)

# ---------- servidor ----------
class Srv:
    ofrece = "cand"; tipo = "entero"; corte = 0; log = []; dados = 0; completos = 0; cortes = 0
def modo(ofrece, tipo="entero", corte=0):
    Srv.ofrece, Srv.tipo, Srv.corte, Srv.dados, Srv.completos, Srv.cortes = ofrece, tipo, corte, 0, 0, 0
    diz(f"servidor: ofrece {B[ofrece].ver}, {tipo}" + (f" en el byte {corte} de {len(B[ofrece].data)}" if corte else ""))
class H(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(s, *a): pass
    def apunta(s, x): Srv.log.append(f"{time.time()-T0:7.1f}s {x}")
    def manda(s, cuerpo, tipo="application/json"):
        s.send_response(200); s.send_header("Content-Type", tipo); s.send_header("Content-Length", str(len(cuerpo))); s.send_header("Access-Control-Allow-Origin", "*"); s.end_headers(); s.wfile.write(cuerpo)
    def do_GET(s):
        r = urllib.parse.urlparse(s.path).path; b = B[Srv.ofrece]
        if s.headers.get("Host", "").split(":")[0] != "juanjoavila.github.io": s.send_error(421); return
        if r == "/Aely/version.json": s.apunta(f"version.json -> {b.ver}"); return s.manda(b.vj)
        if r == "/Aely/apk.json": return s.manda(json.dumps({"versionCode": int(os.environ["APKN"]), "versionName": "0", "url": "", "sha256": ""}).encode())
        if r == "/Aely/beta-delivery.json": return s.manda(b.entrega)
        if r != "/Aely/bundle.zip": s.apunta("404 " + r); s.send_error(404); return
        t, corte, d = Srv.tipo, Srv.corte, b.data; m = re.match(r"bytes=(\d+)-", s.headers.get("Range") or ""); ini = int(m.group(1)) if m else 0
        if t == "trunco": d = d[:corte]            # la mitad del fichero, dada por buena
        s.send_response(206 if m else 200); s.send_header("Content-Type", "application/zip"); s.send_header("Accept-Ranges", "bytes")
        if m: s.send_header("Content-Range", f"bytes {ini}-{len(d)-1}/{len(d)}")
        s.send_header("Content-Length", str(len(d) - ini)); s.end_headers(); fin = corte if t == "corta" else len(d); i = ini
        try:
            while i < fin:
                x = d[i:min(fin, i + 16384)]; s.wfile.write(x); s.wfile.flush(); i += len(x); Srv.dados = i
                if t == "lento": time.sleep(.2)
        except OSError as e: s.apunta(f"bundle {b.ver} {t}: el movil corta en {i} ({type(e).__name__})"); s.close_connection = True; return
        if t == "corta":
            Srv.cortes += 1; s.apunta(f"bundle {b.ver}: CORTADO en {i} de {len(d)} (desde {ini})"); s.close_connection = True; time.sleep(.3)
            try: s.connection.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0)); socket.socket.close(s.connection)
            except OSError: pass
            return
        Srv.completos += 1; s.apunta(f"bundle {b.ver} {t}: dado entero, {i} bytes (desde {ini})")
class HS(http.server.ThreadingHTTPServer):
    daemon_threads = True
    def handle_error(s, *a): pass
def servidor():
    c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain(f"{DIR}/ca/srv.pem", f"{DIR}/ca/srv.key"); s = HS(("127.0.0.1", 18443), H)
    s.socket = c.wrap_socket(s.socket, server_side=True, do_handshake_on_connect=False); threading.Thread(target=s.serve_forever, daemon=True).start()

# ---------- movil ----------
def diz(*a): print(f"[{time.time()-T0:6.0f}s]", *a, flush=True)
def adb(*a, t=120, raw=False):
    try: r = subprocess.run(["adb", *a], capture_output=True, timeout=t)
    except subprocess.TimeoutExpired: return b"" if raw else "TIMEOUT"
    return r.stdout if raw else (r.stdout + r.stderr).decode("utf8", "replace").strip()
def sh(c, t=120): return adb("shell", c, t=t)
def ok(name, cond, info=""):
    s = "OK" if cond else "FALLO"; res.append((s, name, str(info)[:600])); diz(">>", s, name, "|", str(info)[:600]); return bool(cond)
def nota(name, info): res.append(("DATO", name, str(info)[:900])); diz("--", name, "|", str(info)[:900])
def shot(name):
    global n; n += 1
    try: Image.open(io.BytesIO(adb("exec-out", "screencap", "-p", raw=True))).convert("RGB").resize((432, 936)).save(f"{OUT}/{n:03d}-{name}.jpg", quality=70)
    except Exception as e: diz("sin captura", name, e)
def red(on):
    v = "enable" if on else "disable"; sh(f"svc wifi {v}"); sh(f"svc data {v}"); fin = time.time() + 40
    while time.time() < fin:
        hay = "1 received" in sh("ping -c1 -W1 10.0.2.2")
        if hay == on: break
        time.sleep(1)
    else: ok(f"la red del emulador se pone {on}", False)
    time.sleep(3 if on else 1)
def arranque(t=600):
    adb("wait-for-device", t=t); fin = time.time() + t
    while time.time() < fin and sh("getprop sys.boot_completed", 10) != "1": time.sleep(3)
    time.sleep(8); adb("root"); time.sleep(3); adb("wait-for-device", t=60)
CA = r"""
set -e
C=/system/etc/security/cacerts; A=/apex/com.android.conscrypt/cacerts; W=/data/local/tmp/ca
rm -rf $W; mkdir -p $W; if [ -d $A ]; then cp $A/* $W/; else cp $C/* $W/; fi
mount -t tmpfs tmpfs $C; cp $W/* $C/; cp /data/local/tmp/@H@.0 $C/; chown root:root $C/*; chmod 644 $C/*; chcon u:object_r:system_file:s0 $C $C/*
if [ -d $A ]; then for z in 1 $(pidof zygote64) $(pidof zygote) $(pidof zygote_next); do nsenter --mount=/proc/$z/ns/mnt -- /bin/mount --bind $C $A || true; done; fi
printf '127.0.0.1 localhost\n::1 ip6-localhost\n10.0.2.2 juanjoavila.github.io\n' > /data/local/tmp/hosts; chcon u:object_r:system_file:s0 /data/local/tmp/hosts; chmod 644 /data/local/tmp/hosts
mount --bind /data/local/tmp/hosts /system/etc/hosts
for i in iptables ip6tables; do $i -w -I OUTPUT 1 -j REJECT; $i -w -I OUTPUT 1 -o lo -j ACCEPT; done
iptables -w -I OUTPUT 1 -d 10.0.2.0/24 -j ACCEPT
echo LISTO"""
def apano():
    """Solo entorno: certificado de prueba, nombre de Pages hacia el runner y el resto de internet cerrado (nada llega a produccion)."""
    h = open(f"{DIR}/ca/hash").read().strip(); adb("push", f"{DIR}/ca/ca.pem", f"/data/local/tmp/{h}.0"); open("/tmp/ca.sh", "w").write(CA.replace("@H@", h)); adb("push", "/tmp/ca.sh", "/data/local/tmp/ca.sh")
    r = sh("sh /data/local/tmp/ca.sh"); ok("entorno: certificado y red propia puestos", r.endswith("LISTO"), r[-300:])
    for a in ("global captive_portal_mode 0", "global private_dns_mode off", "global hide_error_dialogs 1", "global verifier_verify_adb_installs 0", "global stay_on_while_plugged_in 7"): sh("settings put " + a)
    sh("input keyevent 82"); red(True)
    nota("entorno", sh("getprop ro.build.fingerprint") + " | SELinux " + sh("getenforce") + " | " + sh("ping -c1 -W2 juanjoavila.github.io | head -1") + " | fuera: " + sh("ping -c1 -W2 8.8.8.8 | tail -2 | head -1")[:80])

def pref(): return sh(f"cat {D}/shared_prefs/CapWebViewSettings.xml")
def enuso(): m = re.search(r'name="serverBasePath">([^<]*)<', pref()); return m.group(1) if m else "public"
def siguiente(): m = re.search(r'name="nextVersion">([^<]*)<', pref()); return m.group(1) if m else ""
def disco(): return sh(f"cd {D}/files 2>/dev/null && ls -d temp_* update_* capgo_* *.tmp *.dat *.zip versions/* 2>/dev/null | while read f; do echo \"$f $(du -sk $f | cut -f1)K\"; done | tr '\\n' ';'") + f" | en uso {enuso().split('/')[-1]} | siguiente {siguiente() or '-'}"
def vivo(): return sh(f"pidof {P}")
def mata(): p = vivo(); sh(f"kill -9 {p}"); time.sleep(2); return f"kill -9 {p}; despues: {vivo() or 'muerta'}"
def home(): sh("input keyevent HOME"); time.sleep(1)
def espera(que, f, t=60, paso=.5):
    fin = time.time() + t
    while time.time() < fin:
        x = f()
        if x: return x
        time.sleep(paso)
    diz("no llega:", que); return None

# ---------- la web de dentro, por el puerto de depuracion que Android deja abierto en un emulador userdebug ----------
class Web:
    def __init__(s, t=60):
        s.err = []; s.i = 0; fin = time.time() + t; s.ws = None; ult = ""
        while time.time() < fin:
            try:
                p = vivo().split()[0]; subprocess.run(["adb", "forward", "tcp:9333", f"localabstract:webview_devtools_remote_{p}"], capture_output=True, timeout=20)
                l = json.load(urllib.request.urlopen("http://127.0.0.1:9333/json", timeout=5)); u = [x for x in l if x.get("type") == "page" and "localhost" in x["url"]][0]["webSocketDebuggerUrl"]
                s.ws = websocket.create_connection(re.sub(r"//[^/]*/", "//127.0.0.1:9333/", u), timeout=60, suppress_origin=True)
                s.cmd("Runtime.enable"); return
            except Exception as e: ult = repr(e); time.sleep(1.5)
        raise RuntimeError("la web no contesta: " + ult)
    def cmd(s, m, **p):
        s.i += 1; s.ws.send(json.dumps({"id": s.i, "method": m, "params": p}))
        while True:
            r = json.loads(s.ws.recv())
            if r.get("method") == "Runtime.exceptionThrown": d = r["params"]["exceptionDetails"]; s.err.append(((d.get("exception") or {}).get("description") or d.get("text", ""))[:300])
            if r.get("id") == s.i:
                if "error" in r: raise RuntimeError(str(r["error"]))
                return r["result"]
    def ev(s, js):
        r = s.cmd("Runtime.evaluate", expression=js, returnByValue=True, awaitPromise=True, userGesture=True)
        if "exceptionDetails" in r: raise RuntimeError(js[:80] + " -> " + str(r["exceptionDetails"].get("exception", {}).get("description"))[:300])
        return r["result"].get("value")
    def fin(s):
        try: s.ws.close()
        except Exception: pass
def abre(t=60):
    r = sh(f"am start -W -n {P}/.MainActivity"); w = Web(t)
    lista = espera("app pintada", lambda: w.ev("!document.getElementById('mc-load')&&!!document.getElementById('root')&&document.getElementById('root').innerText.length>40"), t)
    if not lista: diz("SIN PINTAR:", r[-200:])
    time.sleep(2); return w
def ver(w): return w.ev("CONFIG.APP_VERSION")
BOT = "[...document.querySelectorAll('button,[role=button]')].filter(b=>{const r=b.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight})"
def toca(w, rx, sel=None, t=15, duro=True):
    """Dedo de verdad: busca el boton por su texto y toca en su centro."""
    q = f"[...document.querySelectorAll({json.dumps(sel)})]" if sel else BOT
    js = f"(()=>{{const l={q}.filter(b=>/{rx}/i.test((b.innerText||'').trim())||/{rx}/i.test(b.getAttribute('aria-label')||''));for(const b of l.reverse()){{const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,e=document.elementFromPoint(x,y);if(e&&(b.contains(e)||e.contains(b)))return [x,y]}}return null}})()"
    p = espera("boton " + rx, lambda: w.ev(js), t)
    if not p:
        # Tapado o fuera de sitio: se dice quien lo tapa y se pulsa por codigo.
        x = w.ev(f"(()=>{{const b={q}.filter(b=>/{rx}/i.test((b.innerText||'').trim())||/{rx}/i.test(b.getAttribute('aria-label')||'')).pop();if(!b)return null;const r=b.getBoundingClientRect(),e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);const o=e?e.outerHTML.slice(0,200):'nada';b.click();return JSON.stringify(r)+' tapa: '+o}})()")
        if x: nota("boton pulsado por codigo: " + rx, x); time.sleep(1.3); return True
        if duro: shot("no-encuentro"); raise RuntimeError("no encuentro " + rx + " en: " + str(w.ev("document.body.innerText.slice(0,400)")))
        return False
    w.cmd("Input.dispatchTouchEvent", type="touchStart", touchPoints=[{"x": p[0], "y": p[1]}]); time.sleep(.06); w.cmd("Input.dispatchTouchEvent", type="touchEnd", touchPoints=[]); time.sleep(1.3); return True

HUELLA = """(()=>{const s=JSON.parse(localStorage.micartera_v3||'{}'),x=JSON.parse(localStorage.micartera_v3_exp||'null'),e=Array.isArray(x)?x:(x&&x.expenses)||s.expenses||[];
const f=(l,k)=>(l||[]).map(o=>k.map(c=>o[c]).join('|')).sort();
return {gastos:f(e,['id','amount']),deudas:f(s.debts,['id','name','monthly']),metas:f(s.goals,['id','name','target','saved']),recibos:f(s.fixed,['id','name']),presupuesto:s.budget,cuentas:f(s.accounts,['id','name','value'])}})()"""
MAL = "Algo se ha torcido|Actualización incompleta|no se ha podido cargar|Something went wrong"
TEXTO = "document.body.innerText"
def pantallas(w, tag, foto=True):
    """Abre TODAS: pestañas, apartados de Plan, Apuntar y cada fila de Ajustes. -> {pantalla: que paso}"""
    r = {}
    def mira(k, extra=""):
        time.sleep(.9); x = w.ev(f"(()=>{{const t={TEXTO};return [t.length,(t.match(/{MAL}/)||[''])[0]]}})()"); r[k] = ("MAL: " + x[1]) if x[1] else ("VACIA" if x[0] < 60 else "ok" + extra)
        if foto or r[k][:2] != "ok": shot(f"{tag}-{re.sub('[^a-z0-9]+', '-', k.lower())[:40]}")
    for tab in ("inicio", "gastos", "plan", "cartera"):
        w.ev(f"document.querySelector('.botnav-tab[data-tour=\"{tab}\"]').click()"); time.sleep(.8); mira(tab)
        if w.ev("document.querySelector('.botnav-tab.active').dataset.tour") != tab: r[tab] = "NO ABRE"
        if tab == "gastos": r["gastos: se ve 43,21"] = str(w.ev(f"{TEXTO}.includes('43,21')"))
        if tab == "plan":
            for i in range(w.ev("document.querySelectorAll('.v4-seg-btn').length")):
                k = w.ev(f"(()=>{{const b=document.querySelectorAll('.v4-seg-btn')[{i}];b.click();return b.innerText.trim()}})()"); mira("plan " + k)
    w.ev("document.querySelector('.botnav-tab[data-tour=\"inicio\"]').click()"); time.sleep(.8)
    w.ev("window.dispatchEvent(new CustomEvent('mc-open-apuntar'))"); mira("apuntar"); sh("input keyevent 4"); time.sleep(1)
    w.ev("window.dispatchEvent(new CustomEvent('mc-open-banks',{detail:{focus:null}}))"); mira("mis bancos"); sh("input keyevent 4"); time.sleep(1)
    CAPAS = "document.querySelectorAll('.tabsheet,.settings-push.open,[role=dialog]').length"
    FILAS = "(()=>{const o=document.querySelector('.settings-push.open');if(!o)return null;return [...o.querySelectorAll('button.set-row')].map((b,i)=>({i,t:(b.querySelector('.sr-lb')||b).innerText.trim().slice(0,48),g:!!(b.nextElementSibling&&b.nextElementSibling.classList.contains('collapsible')),a:!!(b.nextElementSibling&&b.nextElementSibling.classList.contains('open')),s:!!b.querySelector('.swx')}))})()"
    def ajustes():
        for _ in range(4):
            f = w.ev(FILAS)
            if f: break
            w.ev("window.dispatchEvent(new CustomEvent('mc-open-settings'))"); time.sleep(1.5)
        else: return []
        for x in f:
            if x["g"] and not x["a"]: w.ev(f"document.querySelectorAll('.settings-push.open button.set-row')[{x['i']}].click()")
        time.sleep(1); return w.ev(FILAS) or []
    filas = ajustes(); mira("ajustes"); r["ajustes: filas"] = str(len(filas))
    # Fuera lo que borra, sale de la app o cambia datos: no es una pantalla.
    NO = re.compile(r"cerrar sesi|borrar|eliminar|exportar|descargar|buscar actual|canal|huella|acceso a|compartir (la )?app|restaurar|pruebas|permiso|valorar|empezar de cero", re.I)
    for x in filas:
        k = "ajustes > " + x["t"]
        if x["g"] or x["s"] or NO.search(x["t"]) or k in r: continue
        act = ajustes(); y = next((z for z in act if z["t"] == x["t"] and not z["g"]), None)
        if not y: r[k] = "ya no esta"; continue
        a = w.ev(CAPAS); l0 = w.ev(TEXTO + ".length"); w.ev(f"document.querySelectorAll('.settings-push.open button.set-row')[{y['i']}].click()"); time.sleep(.8); b = w.ev(CAPAS)
        mira(k, " (pantalla)" if b > a else " (en la misma)")
        if b > a:
            for _ in range(3):
                sh("input keyevent 4"); time.sleep(.8)
                if w.ev(CAPAS) <= a: break
    for _ in range(3):
        if not w.ev("!!document.querySelector('.settings-push.open')"): break
        sh("input keyevent 4"); time.sleep(.8)
    return r
def ficheros(b):
    """Lo que hay en el movil contra el zip, fichero a fichero."""
    d = enuso()
    if "/versions/" not in d: return "la web de dentro de la APK"
    l = dict(reversed(x.split(None, 1)) for x in sh(f"cd {d} && find . -type f | sort | xargs sha256sum").splitlines() if len(x.split(None, 1)) == 2)
    l = {k.strip().lstrip("*")[2:]: v for k, v in l.items()}; mal = [f for f in b.files if l.get(f) != b.files[f]]; return f"{len(b.files)} de {len(b.files)} iguales" if not mal else f"DISTINTOS {len(mal)}: {mal[:6]}"
REF = {}
def comprueba(tag, claves, todo=True, sinred=True):
    """Abre la app y mira que version sale, los datos, los ficheros y las pantallas."""
    if sinred: red(False)
    try: w = abre()
    except Exception as e: shot(tag + "-NO-ABRE"); ok(f"{tag}: la app abre", False, repr(e) + " | " + disco()); return None
    shot(tag); v = ver(w); k = next((x for x in B if B[x].ver == v), v); s = "SIN RED" if sinred else "con red"
    ok(f"{tag}: abre {s} y es {' o '.join(B[c].ver for c in claves)}", k in claves, f"{v} | {disco()}")
    if k not in B: return None
    b = B[k]; f = ficheros(b); ok(f"{tag}: la web del movil es la {v} entera", "iguales" in f, f)
    h = w.ev(HUELLA); ok(f"{tag}: gasto 43,21 y demas datos siguen", any("43.21" in g for g in h["gastos"]) and (not REF.get("datos") or h == REF["datos"]), json.dumps(h, ensure_ascii=False)); REF.setdefault("datos", h)
    if todo:
        # Cada fichero, pedido como lo pide la app, y cada pieza aparte cargada de verdad.
        q = [x for x in b.files if x not in ("index.html", ".nojekyll")]
        m = w.ev("(async()=>{const o={};for(const f of " + json.dumps(q) + "){try{const r=await fetch(f);const d=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());o[f]=[...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,'0')).join('')}catch(e){o[f]=String(e)}}return o})()")
        mal = [x for x in q if m.get(x) != b.files[x]]; ok(f"{tag}: la app lee sus {len(q)} ficheros {s}", not mal, mal[:5])
        c = w.ev("(async()=>{const o=[];for(const [s,n] of " + json.dumps(b.trozos) + "){try{await trozoCarga(s,n);if(typeof window[n]!=='function')o.push(s+':'+n)}catch(e){o.push(s+':'+n+' '+e)}}return o})()")
        ok(f"{tag}: cargan las {len(b.trozos)} piezas de pantalla {s}", not c, c or ", ".join(x[0] for x in b.trozos))
        r = pantallas(w, tag); mal = {a: x for a, x in r.items() if x[:2] in ("MA", "VA", "NO", "Fa")}
        ref = REF.get(k); dif = {a: (x, r.get(a)) for a, x in ref.items() if r.get(a) != x} if ref else {}
        ok(f"{tag}: {len(r)} pantallas abren {s}" + (" igual que en la version intacta" if ref else " (referencia)"), not mal and not dif and len(r) > 12, mal or dif or list(r)); REF.setdefault(k, r); open(f"{OUT}/pantallas-{tag}.json", "w").write(json.dumps(r, ensure_ascii=False, indent=1))
    else: time.sleep(13)   # pasa el plazo de 10 s en que el plugin se vuelve atras si nadie confirma
    ok(f"{tag}: pasado el plazo del plugin sigue en {v}", ver(w) == v and not [e for e in w.err if "NetworkError" not in e and "Failed to fetch" not in e], w.err[:3] or disco())
    w.fin(); l = adb("logcat", "-d", "-b", "crash"); ok(f"{tag}: sin cierres de la app", P not in l, l[-300:] if P in l else ""); return k
def guarda(q): red(False); sh(f"am force-stop {P}"); time.sleep(1); diz("foto de datos", q, sh(f"cd {D} && tar cf /data/local/tmp/{q}.tar . && ls -l /data/local/tmp/{q}.tar"))
def repone(q):
    red(False); sh(f"am force-stop {P}"); time.sleep(1); sh("logcat -c; logcat -b crash -c")
    r = sh(f"cd {D} && find . -mindepth 1 -maxdepth 1 -exec rm -rf {{}} + ; tar xpf /data/local/tmp/{q}.tar && restorecon -RF {D} && echo YA"); diz("repuesto", q, r[-60:], disco())
def actualiza(tag, k, todo=True, manual=False):
    """CONTROL: con la red entera, la version nueva SI entra. Sin esto, «no se rompe» no dice nada."""
    antes = enuso(); modo(k); red(True); w = abre(); de = ver(w); w.fin()
    nx = espera("bajada y apuntada", siguiente, 90); nota(f"{tag}: bajada", disco()); home(); x = espera("activada", lambda: enuso() != antes, 40); time.sleep(4)
    ok(f"{tag}: CONTROL, descarga entera: de {de} a {B[k].ver}", nx and x and Srv.completos >= 1, f"completas {Srv.completos} | {disco()}"); sh(f"am force-stop {P}"); return comprueba(tag, [k], todo)
def logs(tag): open(f"{OUT}/logcat-{tag}.txt", "w").write("\n".join(l for l in adb("logcat", "-d").splitlines() if re.search(r"apgo|apacitorUpdater|DownloadService|WM-|AndroidRuntime|FATAL|MiCartera", l))[-400000:])

def base():
    servidor(); arranque(); apano(); i = adb("install", f"{DIR}/base.apk", t=300); ok("instala la APK publicada", "Success" in i, i[-200:]); sh(f"pm grant {P} android.permission.POST_NOTIFICATIONS")
    nota("APK", " ".join(sh(f"dumpsys package {P} | grep -E 'versionCode|versionName'").split())); red(False); w = abre(90); shot("apk-recien")
    nota("WebView", w.ev("navigator.userAgent")); nota("web que trae la APK", ver(w))
    toca(w, "^(Empezar|Start)"); toca(w, "^(Siguiente|Next)"); [toca(w, r"^\+$", t=8) for _ in range(3)]; toca(w, "^(Empezar con|Start with)"); time.sleep(3)
    toca(w, "^(Saltar|Skip)$", t=8, duro=False); toca(w, "^(Entendido|Got it)", t=4, duro=False); shot("inicio")
    toca(w, ".", sel=".botnav-fab"); time.sleep(1.5); [toca(w, k, sel=".v4-keys button", t=8) for k in ("^4$", "^3$", "^[,.]$", "^2$", "^1$")]; shot("apuntar"); toca(w, r"^(✓ *)?(Apuntar|Guardar|Add).*43"); time.sleep(4); shot("gasto-apuntado")
    ok("gasto 43,21 apuntado con el dedo", any("43.21" in g for g in w.ev(HUELLA)["gastos"]), w.ev(HUELLA))
    # Mas datos inventados, para que Plan y Cartera tengan algo que perder.
    w.ev("""(()=>{const s=JSON.parse(localStorage.micartera_v3);s.debts=[{id:'d1',name:'Coche de prueba',total:12000,monthly:250,rate:6,start:'2026-01',months:48,account:'sabadell'}];s.goals=[{id:'g1',name:'Viaje de prueba',target:4000,saved:1500,emoji:'✈️'}];s.fixed=[{id:'f1',name:'Internet de prueba',amount:40,day:5,account:'sabadell'}];if(!(s.accounts||[]).length)s.accounts=[{id:'c1',ent:'sabadell',name:'Cuenta de prueba',value:1000}];localStorage.micartera_v3=JSON.stringify(s);location.reload()})()""")
    w.fin(); time.sleep(8); w = abre(); h = w.ev(HUELLA); ok("datos inventados dentro", h["deudas"] and h["metas"] and h["recibos"], h); w.fin(); time.sleep(8)
    home(); sh(f"am force-stop {P}"); actualiza("base", "cand", False)


# ---------- i259: quitar de recientes y abrir enseguida desde el icono ----------
DEMORAS = {"d02": [.2, .4], "d06": [.6], "d1": [1.0], "d3": [3.0]}
LISTENER = f"{P}/{P}.TrExpenseListener"
AJ = "com.android.settings"
ETIQ = {P: r"Aely|Fuvy.*|Mi Cartera", AJ: r"Ajustes|Settings"}
EV = "am_kill|am_proc_died|am_proc_start|wm_task_removed|wm_create_activity|wm_restart_activity|wm_destroy_activity|wm_finish_activity|am_crash|am_anr"
FILAS = []
def nodos():
    sh("uiautomator dump /sdcard/u.xml >/dev/null 2>&1", 60); x = sh("cat /sdcard/u.xml"); r = []
    for m in re.finditer(r"<node [^>]*>", x):
        n = m.group(0); t = re.search(r' text="([^"]*)"', n); d = re.search(r' content-desc="([^"]*)"', n); b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
        if b: a = list(map(int, b.groups())); r.append(((t and t.group(1)) or (d and d.group(1)) or "", (a[0] + a[2]) // 2, (a[1] + a[3]) // 2))
    return r
def busca(rx, tope=9999): return next(((x, y) for t, x, y in nodos() if re.fullmatch(rx, t) and y < tope), None)
def tam():
    w, h = re.findall(r"(\d+)x(\d+)", sh("wm size"))[-1]; return int(w), int(h)
def inicio_limpio(): sh("input keyevent HOME"); time.sleep(1); sh("input keyevent HOME"); time.sleep(1.2)
def cajon():
    W, H = tam(); inicio_limpio(); sh(f"input swipe {W//2} {int(H*.75)} {W//2} {int(H*.15)} 250"); time.sleep(2)
def pon_icono(pkg, col):
    """Deja el icono en la pantalla de inicio (arrastrandolo desde el cajon) y devuelve donde esta."""
    W, H = tam(); inicio_limpio(); p = busca(ETIQ[pkg], H * .7)   # mas abajo son sugerencias que cambian solas: una acabo siendo Gmail
    if p: return p
    cajon(); p = busca(ETIQ[pkg])
    for _ in range(4):
        if p: break
        sh(f"input swipe {W//2} {int(H*.8)} {W//2} {int(H*.3)} 400"); time.sleep(1.5); p = busca(ETIQ[pkg])
    if not p: shot("sin-icono-cajon"); return None
    sh(f"input draganddrop {p[0]} {p[1]} {int(W*col)} {int(H*.45)} 2500"); time.sleep(2.5); inicio_limpio(); shot("inicio-con-icono"); return busca(ETIQ[pkg], H * .7)
def delante(): return " ".join(sh("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity' | head -2").split())
def recientes(): return sh("dumpsys activity recents | grep -E '\\* Recent #'")
def salida_ult(pkg):
    x = sh(f"dumpsys activity exit-info {pkg}")
    m = re.search(r"ApplicationExitInfo #0:(.*?)(?:ApplicationExitInfo #1:|\Z)", x, re.S)
    return " ".join(m.group(1).split()) if m else ""
def guion(pkg, demora, xy, n, tanda):
    W, H = tam(); otro = AJ if pkg == P else P
    if otro == AJ: sh(f"am force-stop {AJ}")
    # La nuestra no se puede forzar a parar en el control: sin tarjeta basta con quitarla antes.
    inicio_limpio(); sh(f"input tap {xy[0]} {xy[1]}"); time.sleep(5)
    abre_antes = pkg in delante()
    if not abre_antes: shot(f"{tanda}-no-abre-antes"); sh(f"am start -n {pkg}/" + (".MainActivity" if pkg == P else ".Settings")); time.sleep(5)
    p1 = sh(f"pidof {pkg}"); sh("input keyevent KEYCODE_APP_SWITCH"); time.sleep(1.8)
    tarjetas = recientes(); sh("logcat -c; logcat -b events -c")
    t = sh(f"cmd input swipe {W//2} {int(H*.5)} {W//2} {int(H*.04)} 100; log -t I259 suelta; a=$(date +%s%N); sleep {demora}; b=$(date +%s%N); cmd input tap {xy[0]} {xy[1]}; c=$(date +%s%N); log -t I259 toque; echo $a $b $c").split()
    time.sleep(.35); d1 = delante(); time.sleep(2.7); d3 = delante(); p3 = sh(f"pidof {pkg}")
    ev = [l for l in sh("logcat -b events -d -v time").splitlines() if re.search(EV, l) and pkg in l]
    lc = [l for l in sh("logcat -d -v time").splitlines() if re.search(r"I259|AndroidRuntime|FATAL|ActivityManager|ActivityTaskManager|chromium|libc|WindowManager.*(TransitionController|Sending)", l) and (pkg in l or re.search(r"I259|FATAL|AndroidRuntime|libc", l))]
    quitada = any("wm_task_removed" in l for l in ev); arranca = any(re.search(r"START u0.*" + re.escape(pkg), l) for l in lc); crash = any(re.search(r"am_crash|am_anr", l) for l in ev) or any("FATAL EXCEPTION" in l for l in lc)
    frente = pkg in d3
    res_ = "CIERRE" if crash else "delante" if frente else "arranca-y-no-queda" if arranca else "toque-sin-efecto"
    exi = salida_ult(pkg)
    fila = dict(abre_antes=abre_antes, tanda=tanda, app=pkg.split(".")[-1], demora=demora, n=n, res=res_, quitada=quitada, habia_tarjeta=pkg in tarjetas, pid_antes=p1, pid_despues=p3, mismo_pid=bool(p1) and p1 == p3,
                real_ms=(int(t[1]) - int(t[0])) // 1000000 if len(t) == 3 else None, toque_ms=(int(t[2]) - int(t[1])) // 1000000 if len(t) == 3 else None, delante_035=pkg in d1, delante_3=d3[-120:], salida=exi[:420])
    FILAS.append(fila); diz("REP", json.dumps(fila, ensure_ascii=False))
    mal = res_ != "delante" or not quitada
    with open(f"{OUT}/reps-logcat.txt", "a") as f:
        f.write(f"\n===== {tanda} {pkg} d={demora} n={n} {res_} quitada={quitada}\n" + "\n".join(ev) + "\n" + "\n".join(lc[-(400 if mal else 60):]) + "\n")
    if mal and sum(1 for x in FILAS if x["res"] != "delante") <= 40: shot(f"{tanda}-{pkg.split('.')[-1]}-d{demora}-{n}-{res_}")
    # Dejar recientes vacio para la siguiente.
    inicio_limpio()
    if recientes():
        sh("input keyevent KEYCODE_APP_SWITCH"); time.sleep(1.5); sh(f"cmd input swipe {W//2} {int(H*.5)} {W//2} {int(H*.04)} 100"); time.sleep(1.5); inicio_limpio()
def recientes_bloque(d):
    red(True); modo("cand"); sh("input keyevent HOME")
    xy = {P: pon_icono(P, .28), AJ: pon_icono(AJ, .72)}
    ok("iconos puestos en la pantalla de inicio", all(xy.values()), str(xy))
    nota("navegacion", sh("settings get secure navigation_mode") + " | SDK " + sh("getprop ro.build.version.sdk") + " | exit-info antes: " + salida_ult(P)[:300])
    for demora in DEMORAS[d]:
        for tanda, pkg, permiso in (("con-lector", P, "allow"), ("sin-lector", P, "disallow"), ("control-ajustes", AJ, "disallow")):
            if not xy[pkg]: continue
            sh(f"cmd notification {permiso}_listener {LISTENER}"); sh(f"am force-stop {P}"); sh(f"am force-stop {AJ}"); time.sleep(3)
            nota(f"{tanda} d={demora}: lector", sh("dumpsys notification | grep -A8 -i 'live notification listeners' | grep -c micartera") or "0")
            for n in range(1, 11):
                try: guion(pkg, demora, xy[pkg], n, tanda)
                except Exception as e: traceback.print_exc(); ok(f"rep {tanda} {demora} {n}", False, repr(e))
            l = [x for x in FILAS if x["tanda"] == tanda and x["demora"] == demora]
            nota(f"{tanda} d={demora}", f"el icono abre antes {sum(x['abre_antes'] for x in l)}/{len(l)} | " + " ".join(f"{k}={sum(x['res'] == k for x in l)}" for k in ("delante", "arranca-y-no-queda", "toque-sin-efecto", "CIERRE")) + f" | quitada {sum(x['quitada'] for x in l)}/{len(l)} | mismo pid {sum(x['mismo_pid'] for x in l)} | real ms {[x['real_ms'] for x in l][:3]}")
            open(f"{OUT}/filas.json", "w").write(json.dumps(FILAS, ensure_ascii=False, indent=0))
    open(f"{OUT}/exit-info.txt", "w").write(sh(f"dumpsys activity exit-info {P}") + "\n\n" + sh(f"dumpsys activity exit-info {AJ}"))
def d02(): recientes_bloque("d02")
def d06(): recientes_bloque("d06")
def d1(): recientes_bloque("d1")
def d3(): recientes_bloque("d3")
try: base(); globals()[CASO]()
except Exception as e: traceback.print_exc(); ok("guion terminado", False, repr(e)); shot("excepcion"); logs("excepcion")
else: ok("guion terminado", True)
t = "\n".join(" | ".join(r) for r in res); open(f"{OUT}/RESUMEN.txt", "w").write(t); open(f"{OUT}/servidor.txt", "w").write("\n".join(Srv.log)); print("\n" + t)
sys.exit(any(r[0] == "FALLO" for r in res))
