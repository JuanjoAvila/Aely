#!/usr/bin/env python3
"""Graba el arranque EN FRÍO de la app en simuladores y saca sus fotogramas. Solo para el runner.

  arranque-video.py casos <todos | iphone-claro,ipad-tumbado…>   (la lista, en JSON, para el workflow)
  arranque-video.py grabar <Products> <salida> <caso>   (macOS: vídeos, arranque nativo y lo que cuenta la página)
  arranque-video.py fotogramas <salida>         (necesita ffmpeg)

Existe porque una captura suelta no enseña un destello ni un salto entre el arranque del sistema y
el de la web. No mide fluidez: el simulador va a 60 y en una máquina compartida.
"""
import glob, json, os, re, shutil, signal, subprocess, sys, threading, time

ID = "com.micartera.app"
FONDO = (11, 20, 15)  # #0B140F, el liso del arranque nativo y de la cortina
FPS, LADO = 60, 64
CASOS = ("iphone-vertical", "iphone-claro", "iphone-reducir",
         "ipad-vertical", "ipad-tumbado", "ipad-claro", "ipad-reducir")
# Solo si se piden: «todos» ya gasta siete Macs. Las demás de iPad en oscuro abren en la bienvenida.
A_MANO = ("ipad-inicio", "ipad-pronto", "iphone-pronto")
GIRO = "/tmp/aely-girar"  # el mismo camino que en AelyGirar.swift: el simulador ve el disco del Mac

# Va antes que nada en la página: apunta cuándo se va la cortina y, al rato, cuenta en qué
# condiciones ha arrancado. Así un «claro» o un «reducir» que no cuajó se sabe por el dato.
# Al final, con el arranque ya grabado, pinta una marca en la esquina de arriba a la izquierda DE LA
# PÁGINA: buscarla en el vídeo dice cómo está girado y si la app llena la pantalla, sin suponerlo.
# EL RELOJ: la página da su primer pintado a 0,3-0,5 s y en el vídeo no se ve nada suyo hasta mucho
# después. Desde que existe #mc-load se apuntan diez rAF seguidos, y cada uno cambia el color de dos
# celdas abajo a la izquierda: el vídeo dice cuál se vio primero. Son fondos lisos en su propia capa:
# no cuentan como primer pintado «con contenido» ni obligan a repintar la página.
SONDA = """<script>(function(){var ido=null,alPintar=null,d=document.documentElement;
var ya=function(){return Math.round(performance.now()*10)/10;},r={vis0:document.visibilityState,vis:[],raf:[],rafTs:[]};
// Un latido cada 50 ms: si uno llega tarde, el hilo de la página ha estado parado. Se guarda desde cuándo y cuánto.
r.origen=performance.timeOrigin;r.parones=[];var late=ya();setInterval(function(){var a=ya();if(a-late>250)r.parones.push([late,Math.round(a-late)]);late=a;},50);
document.addEventListener("visibilitychange",function(){r.vis.push([document.visibilityState,ya()]);});
document.addEventListener("DOMContentLoaded",function(){r.dcl=ya();
requestAnimationFrame(function(){r.dclRaf=ya();requestAnimationFrame(function(){r.dclRaf2=ya();});});});addEventListener("load",function(){r.load=ya();});
var de=Element.prototype.animate;
if(de)Element.prototype.animate=function(){var a=de.apply(this,arguments);
if(this.classList.contains("ard-salto")){r.salto=ya();Element.prototype.animate=de;
if(a.ready)a.ready.then(function(){r.saltoListo=ya();r.saltoInicio=a.startTime;},function(){});}return a;};
var RGBW=["#f00","#0f0","#00f","#fff"],mira=new MutationObserver(function(){
if(!document.getElementById("mc-load"))return;mira.disconnect();r.hay=ya();
var c=document.createElement("div"),x=document.createElement("div"),y=document.createElement("div"),n=0;
c.style.cssText="position:fixed;left:14vw;top:92vh;width:20vw;height:5vh;z-index:2147483647;pointer-events:none;will-change:transform";
x.style.cssText="position:absolute;left:0;top:0;width:50%;height:100%";y.style.cssText="position:absolute;left:50%;top:0;width:50%;height:100%";
function pon(){x.style.background=RGBW[n>>2];y.style.background=RGBW[n&3];}
pon();c.appendChild(x);c.appendChild(y);d.appendChild(c);
requestAnimationFrame(function paso(ts){n++;r.raf.push(ya());r.rafTs.push(Math.round(ts*10)/10);pon();if(n<10)requestAnimationFrame(paso);});
});
mira.observe(d,{childList:true,subtree:true});
// El hilo se queda ocupado montando la app: se apunta cuándo hay algo en #root y los dos fotogramas siguientes.
var monta=new MutationObserver(function(){var q=document.getElementById("root");if(!q||!q.firstElementChild)return;monta.disconnect();r.montada=ya();
requestAnimationFrame(function(){r.montadaRaf=ya();requestAnimationFrame(function(){r.montadaRaf2=ya();});});});
monta.observe(d,{childList:true,subtree:true});
addEventListener("mc-splash-gone",function(){ido=Math.round(performance.now());});
requestAnimationFrame(function(){alPintar=d.getAttribute("data-theme");});
setTimeout(function(){var m=document.createElement("div");
m.style.cssText="position:fixed;left:0;top:0;width:40vw;height:15vh;background:#f0f;z-index:2147483647;pointer-events:none";
d.appendChild(m);requestAnimationFrame(function(){r.marca=ya();});},7500);
setTimeout(function(){var p=performance.getEntriesByType("paint").map(function(e){return [e.name,Math.round(e.startTime)];}),g=null;
try{g=JSON.parse(localStorage.getItem("micartera_v3")).settings.theme||null;}catch(e){g="ERROR "+e;}
console.log("SONDA_ANIM "+JSON.stringify({tema:d.getAttribute("data-theme"),temaAlPintar:alPintar,temaGuardado:g,siembra:window.__siembra||null,
reducir:matchMedia("(prefers-reduced-motion:reduce)").matches,ancho:innerWidth,alto:innerHeight,cortinaFuera:ido,pintado:p,reloj:r}));},8500);
})();</script>"""
# El tema vive en el estado guardado. Cambiarlo sobre «lo que hubiera» no hizo nada y nadie se
# enteró hasta mirar los fotogramas (run 50955490530): se siembra el estado ENTERO, con datos
# inventados, y si no se puede escribir se dice.
ESTADO = {
    "fx": 0.92, "budget": 500, "monthStartNet": 1000, "history": [], "streak": 0,
    "accounts": [{"id": "demo-1", "ent": "sabadell", "name": "Cuenta de ejemplo", "value": 1000}],
    "investments": [], "assets": [], "debts": [], "fixed": [], "flows": [], "oneoffs": [], "aportaciones": [],
    "goals": [], "shared": [], "catOverrides": {}, "catRules": {}, "categoryBudgets": {},
    "obAccounts": [], "obLabels": {}, "verNotes": [],
    "tourSeen": True, "setupHint": False, "onboarded": True, "_dataVer": 6, "_netoUnaCuenta": True,
    "settings": {"autoPrices": False, "lang": "es", "theme": "light"}, "lastSync": None, "lastPriceSync": None,
}
SIEMBRA = """<script>try{var s=%s;s.trAnchor=new Date().toISOString().slice(0,7);
localStorage.removeItem("micartera_v3_balhist");localStorage.setItem("micartera_v3_exp","[]");
localStorage.setItem("micartera_v3",JSON.stringify(s));window.__siembra="ok";}catch(e){window.__siembra="ERROR "+e;}</script>"""
# «Pronto»: la cortina se va antes de que la ardilla haya salido. En diez tomas no pasó nunca solo, así que se
# fuerza: el fotograma que pide un MutationObserver (así cuenta la app los tres desde que monta) llega 6 s tarde.
RETIENE = """<script>(function(){var M=window.MutationObserver,raf=window.requestAnimationFrame;
window.MutationObserver=function(f){return new M(function(){
window.requestAnimationFrame=function(g){return setTimeout(function(){raf.call(window,g);},6000);};
try{return f.apply(this,arguments);}finally{window.requestAnimationFrame=raf;}});};
window.MutationObserver.prototype=M.prototype;})();</script>"""


def simctl(*a, check=True, tope=300):
    try:
        r = subprocess.run(["xcrun", "simctl", *a], capture_output=True, text=True, timeout=tope)
    except subprocess.TimeoutExpired as ex:
        # Al agotarse el tope, Python da lo leído en bytes aunque se pidiera texto.
        dicho = "".join(x.decode(errors="replace") if isinstance(x, bytes) else x for x in (ex.stdout, ex.stderr) if x)
        raise RuntimeError("simctl %s: sin acabar en %d s; lo último: %s" % (" ".join(a[:3]), tope, dicho.strip()[-300:]))
    if check and r.returncode:
        raise RuntimeError("simctl %s: %s" % (" ".join(a[:3]), r.stderr.strip()[:400]))
    return r.stdout


def variante(app, destino, caso):
    shutil.copytree(app, destino, symlinks=True)
    pagina = os.path.join(destino, "public", "index.html")
    html = open(pagina, encoding="utf-8").read()
    cabeza = '<html lang="es"><head>'
    assert html.count(cabeza) == 1, "index.html sin una cabecera única"
    mio = SONDA
    if caso in ("claro", "inicio", "pronto"):
        tema = "light" if caso == "claro" else "dark"
        mio += SIEMBRA % json.dumps(dict(ESTADO, settings=dict(ESTADO["settings"], theme=tema)))
    if caso == "pronto":
        mio += RETIENE
    open(pagina, "w", encoding="utf-8").write(html.replace(cabeza, cabeza + mio))
    # En Release, Capacitor solo saca la consola si se le pide.
    ruta = os.path.join(destino, "capacitor.config.json")
    datos = json.load(open(ruta, encoding="utf-8"))
    datos["loggingBehavior"] = "production"
    json.dump(datos, open(ruta, "w", encoding="utf-8"))
    return destino


def girar(udid, productos, salida):
    """Tumba el simulador con XCUITest (`simctl` no sabe) y lo deja así: la prueba sigue viva mientras
    se graba. Una copia de la app que solo admitía horizontal no servía: salía en una franja, con el
    aparato aún de pie (run 50955490530)."""
    plan = glob.glob(os.path.join(productos, "*.xctestrun"))
    assert len(plan) == 1, "se esperaba un .xctestrun y hay %d" % len(plan)
    shutil.rmtree(GIRO, ignore_errors=True)
    os.makedirs(GIRO)
    log = salida + "/girar.log"
    with open(log, "w") as f:
        p = subprocess.Popen(["xcodebuild", "test-without-building", "-xctestrun", plan[0], "-destination", "id=" + udid],
                             stdin=subprocess.DEVNULL, stdout=f, stderr=subprocess.STDOUT)
    fin = time.time() + 600
    while not os.path.exists(GIRO + "/listo"):
        if p.poll() is not None or time.time() > fin:
            p.kill()
            raise RuntimeError("no se ha podido girar: " + open(log, errors="replace").read()[-600:])
        time.sleep(1)
    print("girado", flush=True)
    return p


def elegir(modelo, sdk):
    todos = json.loads(simctl("list", "devices", "available", "-j"))["devices"]
    clave = "iOS-" + sdk.replace(".", "-")
    # Los del iOS con el que se compila: uno más nuevo que el Xcode puede no arrancar.
    lista = [d for rt, ds in todos.items() if rt.endswith(clave) for d in ds if d["name"].startswith(modelo)]
    lista = lista or [d for rt, ds in todos.items() if ".iOS-" in rt for d in ds if d["name"].startswith(modelo)]
    corriente = [d for d in lista if re.fullmatch(r"iPad \(.*\)|iPhone \d+", d["name"])]
    d = (corriente or lista)[-1]
    print("simulador:", modelo, "->", d["name"], "· iOS", sdk, flush=True)
    return d["udid"], d["name"]


def encender(udid):
    # El primer encendido en una máquina recién creada tarda de 1,5 a casi 6 min (medido en ios-build):
    # con el tope de 300 s de los demás comandos se cayó el run entero (22/12/2026).
    for intento in (1, 2):
        ini = time.time()
        try:
            simctl("bootstatus", udid, "-b", tope=720)
            print("encendido en %d s" % (time.time() - ini), flush=True)
            return
        except RuntimeError as ex:
            print("::warning::encendido, intento %d: %s" % (intento, str(ex).replace("\n", " | ")), flush=True)
            if intento == 2:
                raise
            simctl("shutdown", udid, check=False)


def abrir(udid, log):
    with open(log, "w") as f:
        return subprocess.Popen(["xcrun", "simctl", "launch", "--console-pty", udid, ID],
                                stdin=subprocess.DEVNULL, stdout=f, stderr=subprocess.STDOUT)


def cerrar(udid, proceso):
    simctl("terminate", udid, ID, check=False)
    try:
        proceso.wait(15)
    except subprocess.TimeoutExpired:
        proceso.kill()
    time.sleep(2)


def leer(log, espera):
    fin = time.time() + espera
    while True:
        m = re.findall(r"SONDA_ANIM (\{.*\})", open(log, errors="replace").read())
        if m:
            return json.loads(m[-1])
        if time.time() > fin:
            return None
        time.sleep(1)


def segundos(t):
    """«1-02:03:04.56», «3:04.56» o «0:00.01» de `ps`, en segundos."""
    dias, _, resto = t.rpartition("-")
    total = 0.0
    for parte in resto.split(":"):
        total = total * 60 + float(parte)
    return total + 86400 * int(dias or 0)


def leer_ps(texto):
    gasto = {}
    for linea in texto.splitlines():
        m = re.match(r"\s*(\d+)\s+([\d:.-]+)\s+(.+)", linea)
        if m:
            gasto["%s %s" % (os.path.basename(m[3].strip()), m[1])] = segundos(m[2])
    return gasto


def vigilar_cpu(parar, muestras):
    """La CPU gastada por cada proceso del Mac, dos veces por segundo: el simulador usa su mismo reloj."""
    while not parar.wait(.5):
        try:
            texto = subprocess.run(["ps", "-Axo", "pid=,time=,comm="], capture_output=True, text=True, timeout=5).stdout
            muestras.append((time.time(), leer_ps(texto)))
        except Exception as ex:
            print("::warning::ps: %s" % ex, flush=True)
            return


def quien_gasta(muestras, desde, hasta):
    """Núcleos ocupados entre dos momentos, por proceso y en total. Dice si un parón es de la app o de un Mac ahogado."""
    antes = [m for m in muestras if m[0] <= desde][-1:] or muestras[:1]
    luego = [m for m in muestras if m[0] >= hasta][:1] or muestras[-1:]
    if not antes or luego[0][0] <= antes[0][0]:
        return None
    (t0, a), (t1, b) = antes[0], luego[0]
    usa = {k: (v - a.get(k, 0)) / (t1 - t0) for k, v in b.items()}
    orden = sorted(usa.items(), key=lambda x: -x[1])[:8]
    return {"nucleos": os.cpu_count(), "ocupados": round(sum(usa.values()), 2), "ventana_s": round(t1 - t0, 2),
            "procesos": [[k, round(v, 2)] for k, v in orden if v >= .02]}


# Un parón de 4,4 s en ipad-inicio-2 (run 51002420532) dejó «Fuvy» clavado y no se supo si era la app o el Mac.
def toma(udid, base):
    parar, muestras = threading.Event(), []
    vigia = threading.Thread(target=vigilar_cpu, args=(parar, muestras), daemon=True)
    vigia.start()
    try:
        estado = grabar_toma(udid, base)
    finally:
        parar.set()
        vigia.join(6)
    if estado:
        r = estado["reloj"]
        estado["parones"] = [{"ms": ini, "dura": dura, "cpu": quien_gasta(
            muestras, (r["origen"] + ini) / 1000, (r["origen"] + ini + dura) / 1000)} for ini, dura in r["parones"]]
        for x in estado["parones"]:
            if x["dura"] >= 1500:
                print("::warning::%s: la página, parada %d ms desde %d ms · %s" % (
                    os.path.basename(base), x["dura"], x["ms"], json.dumps(x["cpu"])), flush=True)
    return estado


def grabar_toma(udid, base):
    video, aviso = base + ".mp4", base + ".grabadora.log"
    with open(aviso, "w") as f:
        rec = subprocess.Popen(["xcrun", "simctl", "io", udid, "recordVideo", "--codec=h264", "--force", video],
                               stdout=f, stderr=subprocess.STDOUT)
    fin = time.time() + 30
    while "Recording started" not in open(aviso).read():
        if rec.poll() is not None or time.time() > fin:
            rec.kill()
            raise RuntimeError("la grabación no empieza: " + open(aviso).read()[:300])
        time.sleep(.1)
    app = None
    try:
        time.sleep(1.5)  # escritorio quieto: es la referencia para saber cuándo empieza a abrirse
        app = abrir(udid, base + ".log")
        estado = leer(base + ".log", 45)
        time.sleep(1)
    finally:  # una grabadora o una app viva estropearía la toma siguiente
        rec.send_signal(signal.SIGINT)  # con otra señal el mp4 queda sin cerrar
        try:
            rec.wait(60)
        except subprocess.TimeoutExpired:
            rec.kill()
            print("::warning::%s: la grabadora no cierra el vídeo" % os.path.basename(base), flush=True)
        if app:
            cerrar(udid, app)
    return estado


def grabar(productos, salida, quien):
    assert quien in CASOS + A_MANO, "caso desconocido: " + quien
    modelo, caso = quien.split("-")
    os.makedirs(salida, exist_ok=True)
    tmp = os.path.abspath("variantes")
    os.makedirs(tmp)
    paquete = variante(os.path.join(productos, "Release-iphonesimulator", "App.app"), tmp + "/app.app", caso)
    sdk = subprocess.check_output(["xcrun", "--sdk", "iphonesimulator", "--show-sdk-version"], text=True).strip()
    fallos, resumen = [], {}

    def guardar():  # tras cada toma: si el paso se corta por tiempo, lo hecho queda contado
        with open("%s/%s-resumen.json" % (salida, quien), "w") as f:
            json.dump({"tomas": resumen, "fallos": fallos}, f, indent=1, ensure_ascii=False)

    def falla(cual, ex):
        texto = "%s: %s" % (cual, str(ex) or type(ex).__name__)
        fallos.append(texto)
        print("::error::" + texto.replace("\n", " | "), flush=True)
        guardar()

    guardar()
    giro = None
    try:
        udid, nombre = elegir({"iphone": "iPhone", "ipad": "iPad"}[modelo], sdk)
        encender(udid)
        if caso == "reducir":  # hay que reiniciar el simulador para que el ajuste llegue a WebKit
            simctl("spawn", udid, "defaults", "write", "com.apple.Accessibility", "ReduceMotionEnabled", "-bool", "true")
            simctl("shutdown", udid)
            encender(udid)
            time.sleep(15)
        simctl("ui", udid, "appearance", "light" if caso == "claro" else "dark")
        if caso == "tumbado":  # antes de instalar: la prueba instala la app sin la sonda
            giro = girar(udid, productos, salida)
        simctl("install", udid, paquete)
        # La primera apertura tras instalar monta WebKit y crea el estado: no vale como arranque en frío.
        previa = "%s/%s-previa.log" % (salida, quien)
        p = abrir(udid, previa)
        if leer(previa, 120) is None:
            falla(quien, "la página no contesta en la apertura previa")
        time.sleep(5)
        cerrar(udid, p)
        try:
            # Parada antes de su primera instrucción, la app solo enseña el arranque del sistema.
            simctl("launch", "--wait-for-debugger", udid, ID)
            time.sleep(4)
            simctl("io", udid, "screenshot", "%s/%s-arranque-nativo.png" % (salida, quien))
        except Exception as ex:
            falla(quien + " (arranque nativo)", ex)
        for n in (1, 2):
            cual = "%s-%d" % (quien, n)
            try:
                simctl("terminate", udid, ID, check=False)
                time.sleep(3)
                e = toma(udid, "%s/%s" % (salida, cual))
                print(cual, json.dumps(e), flush=True)
                resumen[cual] = {"simulador": nombre, "ios": sdk, "pagina": e}
                if not e:
                    falla(cual, "la página no cuenta su estado")
                    continue
                claro = [e["tema"] == "light", e["temaAlPintar"] == "light"]
                if claro != [caso == "claro"] * 2:
                    falla(cual, "tema %(tema)s, al pintar %(temaAlPintar)s, guardado %(temaGuardado)s, siembra %(siembra)s" % e)
                if e["reducir"] != (caso == "reducir"):
                    falla(cual, "«reducir movimiento» no está como debe")
                if caso in ("inicio", "pronto") and e["siembra"] != "ok":
                    falla(cual, "Inicio no se ha sembrado: %(siembra)s" % e)
                if caso == "pronto" and (e["reloj"].get("salto") is not None or e["cortinaFuera"] is None):
                    falla(cual, "la cortina no se ha ido antes que el salto")
                if (e["ancho"] > e["alto"]) != (caso == "tumbado"):
                    falla(cual, "la página mide %(ancho)d x %(alto)d" % e)
            except Exception as ex:
                falla(cual, ex)
            guardar()
    except Exception as ex:
        falla(quien + " (preparación)", ex)
    finally:
        if giro:
            open(GIRO + "/fin", "w").close()
            try:
                giro.wait(60)
            except subprocess.TimeoutExpired:
                giro.kill()
    return bool(fallos)


def ffmpeg(*a):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)


def tramos(video):
    """(empieza a abrirse, primer fondo liso, primer dibujo de la web), en segundos o None."""
    crudo = subprocess.run(["ffmpeg", "-v", "error", "-i", video, "-vf", "fps=%d,scale=%d:%d:flags=area" % (FPS, LADO, LADO),
                            "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], check=True, stdout=subprocess.PIPE).stdout
    n = LADO * LADO * 3
    cuadros = [crudo[i:i + n] for i in range(0, len(crudo) - n + 1, n)]
    borde = LADO // 10 * LADO * 3  # sin barra de estado ni raya de inicio
    base = cuadros[0]
    distinto = lambda c: sum(abs(a - b) for a, b in zip(c, base)) / n > 3
    liso = lambda c: all(abs(v - FONDO[i % 3]) <= 14 for i, v in enumerate(c[borde:-borde]))
    abre = next((i for i, c in enumerate(cuadros) if distinto(c)), None)
    if abre is None:
        return None, None, None
    fondo = next((i for i in range(abre, len(cuadros)) if liso(cuadros[i])), None)
    web = None if fondo is None else next((i for i in range(fondo, len(cuadros)) if not liso(cuadros[i])), None)
    return tuple(None if i is None else i / FPS for i in (abre, fondo, web))


# Dónde cae en el fotograma el punto (u, v) de la página, y qué lo pone derecho.
GIROS = ((lambda u, v: (u, v), ""), (lambda u, v: (1 - v, u), "transpose=2,"),
         (lambda u, v: (v, 1 - u), "transpose=1,"), (lambda u, v: (1 - u, 1 - v), "hflip,vflip,"))


def enderezar(video):
    """El filtro que pone derecho el vídeo, según dónde sale la marca de la sonda en su último tramo.

    A todos los fotogramas: en un simulador lento la marca puede salir solo en los tres últimos (22/12)."""
    crudo = subprocess.run(["ffmpeg", "-v", "error", "-i", video, "-vf", "fps=%d,scale=100:100:flags=area" % FPS,
                            "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], check=True, stdout=subprocess.PIPE).stdout
    puntos = [(u / 100, v / 100) for u in range(6, 35, 4) for v in (7, 9, 11)]  # bajo la barra de estado
    for ini in range(len(crudo) - 30000, -1, -30000):
        for lleva, filtro in GIROS:
            bien = 0
            for u, v in puntos:
                x, y = lleva(u, v)
                i = ini + (min(99, int(y * 100)) * 100 + min(99, int(x * 100))) * 3
                r, g, b = crudo[i:i + 3]
                bien += r > 180 and g < 90 and b > 180
            if bien >= len(puntos) * .9:
                return filtro
    raise RuntimeError("la marca no sale en su esquina: la app no llena la pantalla o no llegó a pintarla")


def ver_reloj(video, filtro):
    """Segundos de vídeo en que se ve por primera vez cada paso del reloj (0: antes del primer rAF) y la marca."""
    crudo = subprocess.run(["ffmpeg", "-v", "error", "-i", video, "-vf", "fps=%d,%sscale=100:100:flags=area" % (FPS, filtro),
                            "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], check=True, stdout=subprocess.PIPE).stdout

    def color(ini, u, v):
        i = ini + (v * 100 + u) * 3
        p = [x > 150 for x in crudo[i:i + 3]]  # el vídeo no da colores puros, pero sí qué canales mandan
        return {(1, 0, 0): 0, (0, 1, 0): 1, (0, 0, 1): 2, (1, 1, 1): 3, (1, 0, 1): 9}.get(tuple(map(int, p)))

    pasos, marca = {}, None
    for k in range(len(crudo) // 30000):
        ini = k * 30000
        a, b = ({color(ini, u, v) for u in us for v in (93, 94, 95)} for us in ((17, 19, 21), (27, 29, 31)))
        # Celdas enteras de un solo color: a medio fundido o durante el zoom de apertura no cuenta.
        if len(a) == len(b) == 1 and a | b <= {0, 1, 2, 3}:
            n = a.pop() * 4 + b.pop()
            if n <= 10:
                pasos.setdefault(n, k / FPS)
        if marca is None and all(color(ini, u, v) == 9 for u in (10, 20, 30) for v in (7, 9, 11)):
            marca = k / FPS
    return pasos, marca


def cruzar(pagina, pasos, marca, web):
    """Pasa el vídeo al reloj de la página. El cruce es la marca: se sabe cuándo la pintó y cuándo se ve."""
    r = pagina.get("reloj") or {}
    if marca is None or r.get("marca") is None:
        raise RuntimeError("sin la marca no se puede cruzar el vídeo con el reloj de la página")
    # La marca sale a los 7,5 s, con la página quieta, y ahí el vídeo del simulador se descuadra: en el
    # run 50977953326 daba pasos vistos 1 s ANTES de pintarse y otros 3,6 s después. El último paso
    # del reloj cae pegado al arranque: si los dos cruces no concuerdan, manda ese.
    ancla_ms, ancla_s, cruce, difieren = r["marca"], marca, "marca", None
    if pasos.get(10) is not None and len(r.get("raf") or []) == 10:
        difieren = round((marca - pasos[10]) * 1000 - (r["marca"] - r["raf"][9]))
        if abs(difieren) > 100:
            ancla_ms, ancla_s, cruce = r["raf"][9], pasos[10], "rAF 10"
    ms = lambda s: None if s is None else round(ancla_ms - (ancla_s - s) * 1000)
    primero = min(pasos, key=lambda n: (pasos[n], n)) if pasos else None
    visto = ms(pasos[primero] if pasos else web)
    senales = [("#mc-load existe", r.get("hay"), pasos.get(0))]
    senales += [("rAF %d" % (n + 1), t, pasos.get(n + 1)) for n, t in enumerate(r.get("raf") or [])]
    senales += [(n, t, None) for n, t in pagina.get("pintado") or []]
    senales += [("visibilidad: " + n, t, None) for n, t in r.get("vis") or []]
    senales += [("DOMContentLoaded", r.get("dcl"), None),
                ("rAF tras DOMContentLoaded", r.get("dclRaf"), None), ("doble rAF tras DOMContentLoaded", r.get("dclRaf2"), None),
                ("app montada en #root", r.get("montada"), None),
                ("rAF tras montar", r.get("montadaRaf"), None), ("doble rAF tras montar", r.get("montadaRaf2"), None),
                ("load", r.get("load"), None), ("salto: animate()", r.get("salto"), None),
                ("salto: ready", r.get("saltoListo"), None), ("salto: startTime", r.get("saltoInicio"), None),
                ("cortina fuera", pagina.get("cortinaFuera"), None)]
    # `ms_visto` es cuándo se vio ESA señal (solo la tienen los pasos del reloj; en los demás, null);
    # `desfase`, lo que faltaba desde la señal hasta que se vio la página por primera vez.
    return {"primer_visible_ms": visto, "primer_paso_visto": primero, "segun": "reloj" if pasos else "dibujo" if web is not None else None,
            "cruce": cruce, "cruces_difieren_ms": difieren, "dibujo_ms": ms(web), "visibilidad_inicial": r.get("vis0"), "margen_ms": round(1000 / FPS),
            "tabla": [{"senal": n, "ms_web": t, "ms_visto": ms(s), "desfase": None if visto is None else round(visto - t)}
                      for n, t, s in sorted((x for x in senales if x[1] is not None), key=lambda x: x[1])]}


def medidas(imagen):
    return tuple(map(int, subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                                   "stream=width,height", "-of", "csv=p=0", imagen], text=True).strip().split(",")[:2]))


def fotogramas(salida):
    videos = sorted(f[:-4] for f in os.listdir(salida) if f.endswith(".mp4"))
    fallos, tiempos = [], {}
    for v in videos:
        try:
            origen = "%s/%s.mp4" % (salida, v)
            abre, fondo, web = tramos(origen)
            tiempos[v] = {"abre": abre, "fondo": fondo, "web": web}
            print(v, tiempos[v], flush=True)
            if abre is None:
                raise RuntimeError("en el vídeo no se abre nada")
            tumbado = "-tumbado-" in v
            try:
                gira = enderezar(origen)
            except RuntimeError as ex:  # se sacan igual, tal cual: son la pista
                fallos.append("%s: %s" % (v, ex))
                gira = ""
            tiempos[v]["giro"] = gira
            pasos, marca = ver_reloj(origen, gira)
            tiempos[v]["reloj_video"] = {"pasos": pasos, "marca": marca}
            try:
                pagina = json.load(open("%s/%s-resumen.json" % (salida, v.rsplit("-", 1)[0]), encoding="utf-8"))["tomas"][v]["pagina"]
                tiempos[v]["reloj"] = cruzar(pagina or {}, pasos, marca, web)
                print(v, json.dumps(tiempos[v]["reloj"], ensure_ascii=False), flush=True)
            except (OSError, KeyError, RuntimeError) as ex:
                fallos.append("%s: reloj sin cruzar: %s" % (v, ex))
            # Si el arranque del sistema sale negro no hay fondo liso del que pasar: vale el reloj.
            if web is None and pasos:
                web = min(pasos.values())
            if web is None:
                fallos.append(v + ": no se distingue cuándo se ve la web; fotogramas desde que se abre")
            ancho = 700 if tumbado else 420
            carpeta = "%s/fotogramas/%s" % (salida, v)
            os.makedirs(carpeta, exist_ok=True)
            # Desde un poco antes del primer dibujo, para ver el relevo, hasta segundo y medio después.
            desde = max(0, (web if web is not None else abre) - .2)
            ffmpeg("-i", origen, "-vf", "fps=%d,trim=start=%.4f:duration=1.7,setpts=PTS-STARTPTS,%sscale=%d:-2" % (FPS, desde, gira, ancho),
                   "-fps_mode", "passthrough", "-q:v", "4", carpeta + "/f%03d.jpg")
            w, h = medidas(carpeta + "/f001.jpg")
            tiempos[v]["mide"] = [w, h]
            if (w > h) != tumbado:
                fallos.append("%s: el vídeo, ya derecho, mide %d x %d" % (v, w, h))
            if gira:  # el original se guarda tal como lo da el simulador
                ffmpeg("-i", origen, "-vf", gira.rstrip(","), "-pix_fmt", "yuv420p", "%s/fotogramas/%s-derecho.mp4" % (salida, v))
            # Hojas para mirarlo de un vistazo, cada 50 ms y de izquierda a derecha: la apertura
            # entera (sistema incluido) y la carga hasta que ya se ve la app.
            for hoja, ini, dura in (("apertura", max(0, abre - .1), 2), ("carga", desde, 3)):
                ffmpeg("-i", origen, "-vf", "fps=20,trim=start=%.4f:duration=%d,setpts=PTS-STARTPTS,%sscale=%d:-2,tile=10x%d:padding=4:color=red"
                       % (ini, dura, gira, 260 if tumbado else 180, dura * 2), "-frames:v", "1", "-q:v", "3", "%s/fotogramas/%s-%s.jpg" % (salida, v, hoja))
        except Exception as ex:
            fallos.append("%s: %s" % (v, ex))
    if not videos:
        fallos.append("no hay vídeos")
    json.dump({"tiempos": tiempos, "fallos": fallos}, open(salida + "/tiempos.json", "w"), indent=1, ensure_ascii=False)
    for f in fallos:
        print("::error::" + f)
    return bool(fallos)


def casos(pedidos):
    lista = list(CASOS) if pedidos.strip() in ("", "todos") else [c for c in re.split(r"[\s,]+", pedidos) if c]
    mal = [c for c in lista if c not in CASOS + A_MANO]
    if mal or not lista:
        sys.exit("casos que no existen: %s. Hay: %s" % (", ".join(mal), ", ".join(CASOS + A_MANO)))
    print(json.dumps(lista))
    return 0


if __name__ == "__main__":
    sys.exit({"casos": casos, "grabar": grabar, "fotogramas": fotogramas}[sys.argv[1]](*sys.argv[2:]))
