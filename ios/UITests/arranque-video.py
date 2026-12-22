#!/usr/bin/env python3
"""Graba el arranque EN FRÍO de la app en simuladores y saca sus fotogramas. Solo para el runner.

  arranque-video.py grabar <App.app> <salida>   (macOS: vídeos, arranque nativo y lo que cuenta la página)
  arranque-video.py fotogramas <salida>         (necesita ffmpeg)

Existe porque una captura suelta no enseña un destello ni un salto entre el arranque del sistema y
el de la web. No mide fluidez: el simulador va a 60 y en una máquina compartida.
"""
import json, os, plistlib, re, shutil, signal, subprocess, sys, time

ID = "com.micartera.app"
FONDO = (11, 20, 15)  # #0B140F, el liso del arranque nativo y de la cortina
FPS, LADO = 60, 64

# Va antes que nada en la página: apunta cuándo se va la cortina y, al rato, cuenta en qué
# condiciones ha arrancado. Así un «claro» o un «reducir» que no cuajó se sabe por el dato.
SONDA = """<script>(function(){var ido=null;
addEventListener("mc-splash-gone",function(){ido=Math.round(performance.now());});
setTimeout(function(){var p=performance.getEntriesByType("paint").map(function(e){return [e.name,Math.round(e.startTime)];});
console.log("SONDA_ANIM "+JSON.stringify({tema:document.documentElement.getAttribute("data-theme"),
reducir:matchMedia("(prefers-reduced-motion:reduce)").matches,ancho:innerWidth,alto:innerHeight,cortinaFuera:ido,pintado:p}));},5000);
})();</script>"""
# El tema se elige en Ajustes y vive en el estado: se cambia sobre el que la app guardó al abrirse
# antes, no sobre uno inventado.
TEMA = """<script>try{var k="micartera_v3",s=JSON.parse(localStorage.getItem(k));
if(s&&s.settings){s.settings.theme="%s";localStorage.setItem(k,JSON.stringify(s));}}catch(e){}</script>"""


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


def variante(app, destino, tema="green", tumbado=False):
    shutil.copytree(app, destino, symlinks=True)
    pagina = os.path.join(destino, "public", "index.html")
    html = open(pagina, encoding="utf-8").read()
    cabeza = '<html lang="es"><head>'
    assert html.count(cabeza) == 1, "index.html sin una cabecera única"
    open(pagina, "w", encoding="utf-8").write(html.replace(cabeza, cabeza + SONDA + TEMA % tema))
    # En Release, Capacitor solo saca la consola si se le pide.
    ruta = os.path.join(destino, "capacitor.config.json")
    datos = json.load(open(ruta, encoding="utf-8"))
    datos["loggingBehavior"] = "production"
    json.dump(datos, open(ruta, "w", encoding="utf-8"))
    if tumbado:  # `simctl` no sabe girar: una copia que solo admite horizontal obliga
        ruta = os.path.join(destino, "Info.plist")
        info = plistlib.load(open(ruta, "rb"))
        for k in ("UISupportedInterfaceOrientations", "UISupportedInterfaceOrientations~ipad"):
            info[k] = ["UIInterfaceOrientationLandscapeRight"]
        plistlib.dump(info, open(ruta, "wb"))
    return destino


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


def toma(udid, base):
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
        estado = leer(base + ".log", 40)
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


def grabar(app, salida):
    os.makedirs(salida, exist_ok=True)
    tmp = os.path.abspath("variantes")
    os.makedirs(tmp)
    normal = variante(app, tmp + "/normal.app")
    claro = variante(app, tmp + "/claro.app", tema="light")
    tumbado = variante(app, tmp + "/tumbado.app", tumbado=True)
    sdk = subprocess.check_output(["xcrun", "--sdk", "iphonesimulator", "--show-sdk-version"], text=True).strip()
    fallos, resumen = [], {}

    def guardar():  # tras cada toma: si el paso se corta por tiempo, lo hecho queda contado
        with open(salida + "/resumen.json", "w") as f:
            json.dump({"tomas": resumen, "fallos": fallos}, f, indent=1, ensure_ascii=False)

    def falla(quien, ex):
        texto = "%s: %s" % (quien, str(ex) or type(ex).__name__)
        fallos.append(texto)
        print("::error::" + texto.replace("\n", " | "), flush=True)
        guardar()

    guardar()
    for modelo in ("iPhone", "iPad"):
        udid = None
        try:
            udid, nombre = elegir(modelo, sdk)
            encender(udid)
            simctl("install", udid, normal)
            # La primera apertura tras instalar monta WebKit y crea el estado: no vale como arranque en frío.
            previa = salida + "/%s-previa.log" % modelo.lower()
            p = abrir(udid, previa)
            if leer(previa, 120) is None:
                falla(modelo, "la página no contesta en la apertura previa")
            time.sleep(5)
            cerrar(udid, p)
        except Exception as ex:  # sin este simulador, aún queda el otro
            falla(modelo + " (preparación)", ex)
            if udid:
                subprocess.Popen(["xcrun", "simctl", "shutdown", udid])
            continue
        casos = [("vertical", normal)] + ([("tumbado", tumbado)] if modelo == "iPad" else [])
        # «reducir» va el último: hay que reiniciar el simulador para que el ajuste llegue a WebKit.
        for caso, paquete in casos + [("claro", claro), ("reducir", normal)]:
            quien = "%s-%s" % (modelo.lower(), caso)
            print("---", quien, flush=True)
            try:
                if caso == "reducir":
                    simctl("spawn", udid, "defaults", "write", "com.apple.Accessibility", "ReduceMotionEnabled", "-bool", "true")
                    simctl("shutdown", udid)
                    encender(udid)
                    time.sleep(15)
                simctl("ui", udid, "appearance", "light" if caso == "claro" else "dark")
                simctl("install", udid, paquete)
                time.sleep(4)
            except Exception as ex:  # un caso roto no se lleva por delante los demás
                falla(quien, ex)
                continue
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
                    elif (e["reducir"] != (caso == "reducir") or (e["tema"] == "light") != (caso == "claro")
                          or (e["ancho"] > e["alto"]) != (caso == "tumbado")):
                        falla(cual, "no ha arrancado en sus condiciones")
                except Exception as ex:
                    falla(cual, ex)
                guardar()
        try:
            simctl("shutdown", udid, check=False)
        except Exception as ex:
            falla(modelo + " (apagado)", ex)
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
            if web is None:
                fallos.append(v + ": no se distingue el paso del fondo liso a la web; fotogramas desde que se abre")
            # La grabación sale del panel, que siempre es vertical.
            gira = "transpose=2," if "-tumbado-" in v else ""
            ancho = 700 if gira else 420
            carpeta = "%s/fotogramas/%s" % (salida, v)
            os.makedirs(carpeta, exist_ok=True)
            # Desde un poco antes del primer dibujo, para ver el relevo, hasta segundo y medio después.
            desde = max(0, (web if web is not None else abre) - .2)
            ffmpeg("-i", origen, "-vf", "fps=%d,trim=start=%.4f:duration=1.7,setpts=PTS-STARTPTS,%sscale=%d:-2" % (FPS, desde, gira, ancho),
                   "-fps_mode", "passthrough", "-q:v", "4", carpeta + "/f%03d.jpg")
            # Hojas para mirarlo de un vistazo, cada 50 ms y de izquierda a derecha: la apertura
            # entera (sistema incluido) y la carga hasta que ya se ve la app.
            for hoja, ini, dura in (("apertura", max(0, abre - .1), 2), ("carga", desde, 3)):
                ffmpeg("-i", origen, "-vf", "fps=20,trim=start=%.4f:duration=%d,setpts=PTS-STARTPTS,%sscale=%d:-2,tile=10x%d:padding=4:color=red"
                       % (ini, dura, gira, 260 if gira else 180, dura * 2), "-frames:v", "1", "-q:v", "3", "%s/fotogramas/%s-%s.jpg" % (salida, v, hoja))
        except Exception as ex:
            fallos.append("%s: %s" % (v, ex))
    if not videos:
        fallos.append("no hay vídeos")
    json.dump({"tiempos": tiempos, "fallos": fallos}, open(salida + "/tiempos.json", "w"), indent=1, ensure_ascii=False)
    for f in fallos:
        print("::error::" + f)
    return bool(fallos)


if __name__ == "__main__":
    sys.exit({"grabar": grabar, "fotogramas": fotogramas}[sys.argv[1]](*sys.argv[2:]))
