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
B = {k: Bundle(k) for k in ("330", "cand", "atras", "salida")}
print({k: (b.ver, b.sha[:12], len(b.data), len(b.files), len(b.trozos)) for k, b in B.items()}, flush=True)

# ---------- servidor ----------
class Srv:
    ofrece = "330"; tipo = "entero"; corte = 0; log = []; dados = 0; completos = 0; cortes = 0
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
        if r == "/Aely/apk.json": return s.manda(open(f"{DIR}/apk.json", "rb").read())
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
class EmuladorMuerto(BaseException): pass   # BaseException: que no se la coman los except de cada paso
def adb(*a, t=120, raw=False):
    try: r = subprocess.run(["adb", *a], capture_output=True, timeout=t)
    except subprocess.TimeoutExpired: return b"" if raw else "TIMEOUT"
    # 25/12: el emulador revento (codigo 139) y el guion siguio 20 min hablando con nadie, y hasta daba OK. Sin proceso no hay prueba: se corta y se repite.
    if b"no devices/emulators found" in r.stderr and subprocess.run(["pgrep", "-f", "qemu-system"], capture_output=True).returncode: raise EmuladorMuerto("el emulador ha muerto")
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
def pasa_plazo():
    """El actualizador (6.50.1) mira a los 10 s de abrir si la version en uso esta confirmada. Si se sale justo entonces, mira la recien puesta,
    que aun no ha arrancado, y la deshace (run 51700695856, 14 ms). Los controles salen despues; ese caso lo provoca caso4."""
    t = Web_abre[0] + 14 - time.time()
    if t > 0: time.sleep(t)
Web_abre = [0]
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
    r = sh(f"am start -W -n {P}/.MainActivity"); Web_abre[0] = time.time(); w = Web(t)
    lista = espera("app pintada", lambda: w.ev("!document.getElementById('mc-load')&&!!document.getElementById('root')&&document.getElementById('root').innerText.length>40"), t)
    if not lista: diz("SIN PINTAR:", r[-200:])
    time.sleep(2); return w
def ver(w): return w.ev("CONFIG.APP_VERSION")
BOT = "[...document.querySelectorAll('button,[role=button]')].filter(b=>{const r=b.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight})"
def toca(w, rx, sel=None, t=15, duro=True):
    """Dedo de verdad: busca el boton por su texto y toca en su centro."""
    # 25/12: el body lleva `zoom` (0,92 con la letra Normal). Hasta Chrome 127 getBoundingClientRect NO lo trae puesto y el dedo y
    # elementFromPoint van en pixeles de pantalla: se tocaba fuera (la X de Novedades, las teclas). Desde 128 (currentCSSZoom) si lo trae.
    q = f"[...document.querySelectorAll({json.dumps(sel)})]" if sel else BOT
    js = f"(()=>{{const l={q}.filter(b=>/{rx}/i.test((b.innerText||'').trim())||/{rx}/i.test(b.getAttribute('aria-label')||''));const z='currentCSSZoom' in Element.prototype?1:(parseFloat(getComputedStyle(document.body).zoom)||1);for(const b of l.reverse()){{const r=b.getBoundingClientRect(),x=(r.left+r.width/2)*z,y=(r.top+r.height/2)*z,e=document.elementFromPoint(x,y);if(e&&b.contains(e))return [x,y]}}return null}})()"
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
    r = {}; vistos = {}
    # 25/12: «Novedades» se quedaba abierta encima de todo el recorrido y, como se medía el texto de la página entera, todo salía «ok»
    # sin haberse visto. Se cierra antes y se mide solo lo que hay A LA VISTA (lo que responde en una rejilla de puntos).
    def destapa():
        for _ in range(4):
            if not w.ev("!!document.querySelector('.wn-panel')"): return True
            toca(w, ".", ".wn-panel .bk-x", 5, False); time.sleep(.6)
        return False
    VISTO = "(()=>{const s=new Set(),t=[];for(let y=.08;y<.93;y+=.03)for(let x=.08;x<.95;x+=.14){const e=document.elementFromPoint(innerWidth*x,innerHeight*y);if(e&&!s.has(e)&&!e.closest('.botnav')){s.add(e);if(/^(IMG|CANVAS)$/.test(e.tagName)&&e.getBoundingClientRect().height>innerHeight*.25)t.push('[imagen grande]');const d=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.data).join('').trim();if(d)t.push(d)}}const c=document.elementFromPoint(innerWidth/2,innerHeight/2);return [t.join(' | '),!!(c&&c.closest('.viewport')),!!document.querySelector('.wn-panel')]})()"
    def mira(k, extra="", pagina=False):
        time.sleep(.9); m = w.ev(f"({TEXTO}.match(/{MAL}/)||[''])[0]"); x = w.ev(VISTO); vistos[k] = x[0]
        r[k] = ("MAL: " + m) if m else "NO SE VE: tapada por Novedades" if x[2] and "ovedades" not in k else "NO SE VE: algo tapa la pestaña" if pagina and not x[1] else "VACIA" if len(x[0]) < 12 else "ok" + extra
        if foto or r[k][:2] != "ok": shot(f"{tag}-{re.sub('[^a-z0-9]+', '-', k.lower())[:40]}")
    espera("novedades", lambda: w.ev("!!document.querySelector('.wn-panel')"), 5)   # sale sola la primera vez, algo después de pintar
    if not destapa(): r["novedades"] = "NO SE CIERRA"
    for tab in ("inicio", "gastos", "plan", "cartera"):
        w.ev(f"document.querySelector('.botnav-tab[data-tour=\"{tab}\"]').click()"); time.sleep(.8); mira(tab, pagina=True)
        if w.ev("document.querySelector('.botnav-tab.active').dataset.tour") != tab: r[tab] = "NO ABRE"
        if tab == "gastos": r["gastos: se ve 43,21"] = str(w.ev(f"{TEXTO}.includes('43,21')"))
        if tab == "plan":
            for i in range(w.ev("document.querySelectorAll('.v4-seg-btn').length")):
                k = w.ev(f"(()=>{{const b=document.querySelectorAll('.v4-seg-btn')[{i}];b.click();return b.innerText.trim()}})()"); mira("plan " + k, pagina=True)
    w.ev("document.querySelector('.botnav-tab[data-tour=\"inicio\"]').click()"); time.sleep(.8)
    w.ev("window.dispatchEvent(new CustomEvent('mc-open-apuntar'))"); mira("apuntar"); sh("input keyevent 4"); time.sleep(1)
    w.ev("window.dispatchEvent(new CustomEvent('mc-open-banks',{detail:{focus:null}}))"); mira("mis bancos"); sh("input keyevent 4"); time.sleep(1)
    if len({vistos[t] for t in ("inicio", "gastos", "plan", "cartera")}) < 4: r["pestañas"] = "NO SE VEN cuatro distintas"
    # 25/12: el conversor y el histórico no cuentan como capa: se quedaban abiertos y lo siguiente salía «ok» viéndose la de antes. Manda lo que se ve.
    def lista(): return " | Ajustes | " in w.ev(VISTO)[0]
    def vuelve():
        for i in range(5):
            # 25/12: el tutorial cierra Ajustes y se queda encima: solo se va con «Saltar» (tapaba las seis filas siguientes, también en la 330).
            if w.ev("(()=>{const b=document.querySelector('.tour-wrap .tour-skip');if(b)b.click();return !!b})()"): time.sleep(.9); continue
            if lista() or not w.ev("!!document.querySelector('.settings-push.open')"): return
            if i < 3: sh("input keyevent 4")
            else: w.ev("(()=>{for(let y=.03;y<.2;y+=.02)for(let x=.03;x<.2;x+=.03){const e=document.elementFromPoint(innerWidth*x,innerHeight*y),b=e&&e.closest('button');if(b&&b.innerText.trim()[0]==='‹'){b.click();return 1}}return 0})()")
            time.sleep(.9)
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
        if not lista(): vuelve()
        if not lista(): r[k] = "NO SE VE: la pantalla de antes no se cierra"; shot(f"{tag}-tapada"); continue
        w.ev(f"document.querySelectorAll('.settings-push.open button.set-row')[{y['i']}].click()"); time.sleep(.8)
        mira(k, " (en la misma)" if lista() else " (pantalla)"); destapa(); vuelve()
    for _ in range(3):
        if not w.ev("!!document.querySelector('.settings-push.open')"): break
        sh("input keyevent 4"); time.sleep(.8)
    open(f"{OUT}/visto-{tag}.json", "w").write(json.dumps(vistos, ensure_ascii=False, indent=1)); return r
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
    nx = espera("bajada y apuntada", siguiente, 90); nota(f"{tag}: bajada", disco()); pasa_plazo(); home(); x = espera("activada", lambda: enuso() != antes, 40); time.sleep(4)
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
    home(); sh(f"am force-stop {P}"); actualiza("base-330", "330"); logs("base"); guarda("s330")

def a_medias(tag, k, tipo, corte, desde, red_antes=True, cierre="kill"):
    """Baja `k` y corta a mitad. red_antes: se va la red y luego muere la app; si no, muere con la red puesta."""
    b = B[k]; modo(k, tipo, corte); antes = enuso(); red(True); sh(f"am start -W -n {P}/.MainActivity")
    if tipo == "lento":
        peso = lambda: int((re.findall(r"^\d+$", sh(f"cat {D}/files/temp_*.tmp 2>/dev/null | wc -c"), re.M) or ["0"])[0])
        x = espera("media descarga en el movil", lambda: peso() > len(b.data) * .4, 60, .2); nota(f"{tag}: en el movil al cortar", f"{x and peso()} de {len(b.data)} bytes")
        ok(f"{tag}: cortada a mitad de verdad", x and not Srv.completos, disco())
    elif tipo == "corta": x = espera("corte", lambda: Srv.cortes, 60); time.sleep(4); ok(f"{tag}: el servidor corto en {corte}", x and not Srv.completos, Srv.log[-1:])
    else: x = espera("entrega truncada", lambda: Srv.completos, 60); time.sleep(4); ok(f"{tag}: el movil recibio el fichero a medias dado por bueno", x, Srv.log[-1:])
    if red_antes: red(False)
    nota(f"{tag}: muerte", mata() if cierre == "kill" else sh(f"am force-stop {P}") or "force-stop")
    if not red_antes: time.sleep(4); red(False)
    nota(f"{tag}: disco tras el corte", disco()); ok(f"{tag}: la web en uso no ha cambiado", enuso() == antes and not siguiente(), disco()); sh(f"am force-stop {P}") if vivo() else None
def recupera(tag, k, todo=False): sh(f"am force-stop {P}"); return actualiza(tag + "-y-luego-entera", k, todo)

def pasos(*ls):
    """Cada corte por separado: si el guion tropieza en uno, los demas se hacen igual."""
    for f in ls:
        try: f()
        except Exception as e: traceback.print_exc(); ok("guion: un paso se ha roto", False, repr(e)[:500]); shot("excepcion"); logs(f"excepcion-{n}")
def caso1(cuales=range(6)):
    N = len(B["cand"].data)
    actualiza("control-cand", "cand")
    def p0(): repone("s330"); a_medias("1a-mitad", "cand", "corta", N // 2, "330"); comprueba("1a-mitad", ["330"]); recupera("1a-mitad", "cand"); logs("1a")
    def p1(): repone("s330"); a_medias("1b-red-fuera", "cand", "lento", 0, "330"); comprueba("1b-red-fuera", ["330"]); sh(f"am force-stop {P}"); comprueba("1b-segunda-vez", ["330"], False); recupera("1b-red-fuera", "cand"); logs("1b")
    def p2(): repone("s330"); a_medias("1c-muerta-con-red", "cand", "lento", 0, "330", red_antes=False); comprueba("1c-muerta-con-red", ["330"], False); recupera("1c-muerta-con-red", "cand")
    def p3(): repone("s330"); a_medias("1d-primer-kb", "cand", "corta", 1000, "330"); comprueba("1d-primer-kb", ["330"], False)
    def p4(): repone("s330"); a_medias("1e-ultimo-byte", "cand", "corta", N - 1, "330"); comprueba("1e-ultimo-byte", ["330"], False); recupera("1e-ultimo-byte", "cand")
    def p5(): repone("s330"); a_medias("1f-truncado", "cand", "trunco", N // 2, "330"); comprueba("1f-truncado", ["330"], False); recupera("1f-truncado", "cand"); logs("1f")
    pasos(*[(p0, p1, p2, p3, p4, p5)[i] for i in cuales])
# 25/12: el emulador muere a partir de unos 15 min; en tres maquinas ninguna llega.
def caso1a(): caso1([0, 1])
def caso1b(): caso1([2, 3])
def caso1c(): caso1([4, 5])

VIGIA = "i=0; while [ $i -lt 6000 ]; do if @Q@; then @H@; echo PILLADO; exit; fi; i=$((i+1)); done; echo NADA"
def vigia(cond, hace): return subprocess.Popen(["adb", "shell", VIGIA.replace("@Q@", cond).replace("@H@", hace)], stdout=subprocess.PIPE, text=True)
def pillado(p, t=90):
    try: return p.communicate(timeout=t)[0].strip()
    except subprocess.TimeoutExpired: p.kill(); return "NADA (tiempo)"
MUERE = f"kill -9 $(pidof {P})"
def entre(tag, k, de):
    """Los cortes entre la descarga y la activacion."""
    repone(de); viejo = "330" if de == "s330" else "cand"; modo(k); red(True); sh(f"am start -W -n {P}/.MainActivity"); x = espera("bajada", siguiente, 90); red(False); nota(f"{tag}a: muerte con la nueva bajada y sin activar", mata()); nota(f"{tag}a: disco", disco())
    ok(f"{tag}a: estaba bajada y sin activar", x and siguiente(), disco()); comprueba(f"{tag}a-bajada-sin-activar", [viejo]); home(); time.sleep(8); nota(f"{tag}a: tras ir a segundo plano SIN RED", disco()); sh(f"am force-stop {P}"); comprueba(f"{tag}a-activada-sin-red", [k])
    repone(de); modo(k); red(True); v = vigia(f"ls -d {D}/files/capgo_unzip_* >/dev/null 2>&1", MUERE); sh(f"am start -n {P}/.MainActivity"); p = pillado(v); red(False); nota(f"{tag}b: disco", disco())
    ok(f"{tag}b: muerta en mitad de descomprimir", "PILLADO" in p and not siguiente(), p); sh(f"am force-stop {P}"); comprueba(f"{tag}b-descomprimiendo", [viejo], False); recupera(f"{tag}b-descomprimiendo", k)
    repone(de); modo(k); red(True); sh(f"am start -W -n {P}/.MainActivity"); espera("bajada", siguiente, 90); red(False); u = enuso(); v = vigia(f"! grep serverBasePath {D}/shared_prefs/CapWebViewSettings.xml | grep -q {u.split('/')[-1]}", MUERE); time.sleep(1); home(); p = pillado(v); nota(f"{tag}c: disco", disco())
    ok(f"{tag}c: muerta en el momento de activarla, sin confirmar", "PILLADO" in p, p); sh(f"am force-stop {P}"); comprueba(f"{tag}c-recien-activada", [viejo, k])
def apagon(tag, cuando):
    """EXTRA: se va la luz del movil (reinicio seco del nucleo, sin vaciar la memoria al disco)."""
    repone("s330"); sh("sync"); modo("cand"); red(True); sh(f"am start -W -n {P}/.MainActivity"); antes = enuso(); espera("bajada", siguiente, 90, .1)
    if cuando == "activada": home(); espera("activada", lambda: enuso() != antes, 40, .1)
    subprocess.Popen(["adb", "shell", "echo b > /proc/sysrq-trigger"]); time.sleep(6); arranque(400); apano(); red(False); nota(f"{tag}: disco tras el apagon", disco()); k = comprueba(tag, ["330", "cand"])
    if k == "330": home(); time.sleep(8); sh(f"am force-stop {P}"); comprueba(tag + "-y-despues", ["330", "cand"])
def caso2():
    actualiza("control-cand", "cand"); pasos(lambda: entre("2", "cand", "s330"), lambda: logs("2"), lambda: apagon("2d-apagon-bajada", "bajada"), lambda: apagon("2e-apagon-activada", "activada"))
    logs("2-apagon")
def caso3():
    N = len(B["atras"].data); actualiza("control-cand", "cand"); guarda("scand"); actualiza("control-atras", "atras"); guarda("satras")
    def p0(): repone("scand"); a_medias("3a-atras-mitad", "atras", "lento", 0, "cand"); comprueba("3a-atras-mitad", ["cand"]); recupera("3a-atras-mitad", "atras")
    def p1(): repone("scand"); a_medias("3b-atras-servidor", "atras", "corta", N // 2, "cand"); comprueba("3b-atras-servidor", ["cand"], False); entre("3c", "atras", "scand"); logs("3")
    def p2(): repone("s330"); actualiza("3d-de-330-a-la-vuelta-atras", "atras", False)
    def p3(): repone("satras"); modo("cand"); red(True); w = abre(); time.sleep(12); w.fin(); ok("3e: desde la vuelta atras, un numero menor NO entra", not siguiente() and not Srv.completos, disco())
    def p4(): repone("satras"); actualiza("3f-salida-control", "salida"); repone("satras"); a_medias("3g-salida-mitad", "salida", "lento", 0, "atras"); comprueba("3g-salida-mitad", ["atras"]); recupera("3g-salida-mitad", "salida"); logs("3-salida")
    pasos(p0, p1, p2, p3, p4)
def tiempos():
    """Del registro del movil: cuando empezo el ultimo plazo de 10 s antes de salir, cuando paso a segundo plano y si deshizo la version."""
    l = [x for x in sh("logcat -d -v epoch").splitlines() if "CapgoUpdater" in x]; f = max([i for i, x in enumerate(l) if "moved to background" in x] or [-1])
    a = [i for i, x in enumerate(l[:max(f, 0)]) if "then check for notifyAppReady" in x]
    if f < 0 or not a: return None, False
    s = lambda x: float(x.split()[0]); return s(l[f]) - s(l[a[-1]]), any("roll back current bundle" in x for x in l[f:])
def caso4(tope=45 * 60, claves=("cand", "atras"), exige=True):
    """Provoca la carrera de los 10 s: desde la 330, sale justo al vencer el plazo, ajustando la hora con lo medido. Tras cada fallo: sigue la 330
    con sus datos, no queda rechazada y, al volver a abrir con red y salir otra vez, entra sola."""
    fin = time.time() + tope; i = golpes = otros = 0; falta = 9.25
    while time.time() < fin and golpes < 4:
        i += 1; k = claves[(i - 1) % len(claves)]; repone("s330"); antes = enuso(); modo(k); red(True); sh("logcat -c")
        # 25/12: todo dentro del movil y en una sola orden: abrir con abre() y mirar por adb se comia 12-14 s y el plazo ya habia pasado (60 de 60).
        # Y `print d>0?d:0` en awk ESCRIBE en un fichero llamado 0: sin parentesis la espera salia vacia.
        r = sh(f"am start -n {P}/.MainActivity >/dev/null; i=0; while [ $i -lt 120 ] && ! grep -q 'name=\"nextVersion\"' {D}/shared_prefs/CapWebViewSettings.xml; do sleep .1; i=$((i+1)); done; "
               "t=$(logcat -d -v epoch | grep 'then check for notifyAppReady' | tail -1 | awk '{print $1}'); n=$(date +%s.%N); d=$(awk \"BEGIN{d=$t+" + f"{falta:.3f}" + "-$n;print (d>0?d:0)}\"); sleep $d; input keyevent HOME; echo $i $d")
        nx = siguiente() or enuso() != antes; time.sleep(6)
        real, deshizo = tiempos(); entro = enuso() != antes; diz(f"4-{i}", k, "bajada", bool(nx), "| espera", r[-12:], "| salio a los", real, "| deshizo", deshizo, "| entro", entro)
        if real and not r.strip().endswith(" 0"): falta += max(-.4, min(.4, 9.985 - real)) * .7   # si no hubo espera, llego tarde: no dice nada del ajuste
        if entro or not nx: continue
        if not deshizo: otros += 1; nota(f"4-{i} {k}: NO ENTRA y no es la carrera", disco()); logs(f"4-{i}-otro"); continue
        golpes += 1; logs(f"4-{i}-{k}"); sh(f"am force-stop {P}"); red(False); w = abre(); v = ver(w); h = w.ev(HUELLA)
        rech = w.ev("localStorage.getItem('_otaRechazada')"); w.fin(); ok(f"4-{i}: deshecha a los {real:.3f} s, sigue la 330 con sus datos y sin rechazarla", v == B["330"].ver and h == REF.get("datos") and not rech, f"{v} | rechazada {rech} | {disco()}")
        home(); sh(f"am force-stop {P}"); red(True); w = abre(); w.fin(); espera("bajada otra vez", siguiente, 90); pasa_plazo(); home(); time.sleep(8); sh(f"am force-stop {P}")
        red(False); w = abre(); v = ver(w); h = w.ev(HUELLA); w.fin(); ok(f"4-{i}: a la siguiente vez entra sola, con sus datos", v == B[k].ver and h == REF.get("datos"), f"{v} | {disco()}")
    nota("4: resultado", f"{golpes} carreras provocadas en {i} intentos; {otros} no entraron por otra causa"); (ok if exige else lambda n, c, i: nota(n, i))("4: la carrera se ha provocado", golpes > 0, golpes); ok("4: ninguna falla por otra causa", not otros, otros)
# 25/12: sale 1 de cada 25 y el emulador muere hacia los 15 min. Varias maquinas cortas, solo la candidata; que en una no salga es un dato, no un rojo.
def caso4a(): caso4(8 * 60, ("cand",), False)
caso4b = caso4c = caso4d = caso4a
try: base(); globals()[CASO]()
except EmuladorMuerto as e: ok("guion terminado", False, e)
except Exception as e: traceback.print_exc(); ok("guion terminado", False, repr(e)); shot("excepcion"); logs("excepcion"); print(subprocess.run("adb devices; free -m; pgrep -af qemu | cut -c1-80; sudo dmesg | tail -15", shell=True, capture_output=True, text=True).stdout, flush=True)
else: ok("guion terminado", True)
t = "\n".join(" | ".join(r) for r in res); open(f"{OUT}/RESUMEN.txt", "w").write(t); open(f"{OUT}/servidor.txt", "w").write("\n".join(Srv.log)); print("\n" + t)
sys.exit(any(r[0] == "FALLO" for r in res))
