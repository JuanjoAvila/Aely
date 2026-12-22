#!/usr/bin/env python3
"""Lo que el trabajo de capturas lee en la pantalla del emulador (.github/workflows/android-capturas.yml).

  caja <volcado> <nombre> <paquete>   x1 y1 x2 y2 del icono con ese nombre en el lanzador
  bienvenida <volcado>                bien solo si la app está en la bienvenida y sin sesión
  textos <volcado>                    lo que se lee, tapado si parece un dato: para el registro si algo falla
  lamina <nombre> <paquete>           capturas/lamina.png: todo lo capturado de un vistazo
  comprobar                           la puerta antes de subir nada: ni un dato real en las capturas
"""
import glob
import os
import re
import subprocess
import sys
import xml.etree.ElementTree as ET

YML = ".github/workflows/android-capturas.yml"
# Cada forma lleva un ejemplo inventado: un detector que no caza el suyo diría «cero» siempre.
FORMAS = (
    ("importe", r"\d[\d.,\s]*(€|EUR\b|euros?\b)|€\s*\d", "1.234,56 €"),
    ("correo", r"@", "nadie@example.com"),
    ("IBAN", r"\b[A-Z]{2}\d{2}(\s?[A-Z0-9]{4}){3,}", "ES00 0000 0000 0000 0000 0000"),
)


def leer(f):
    with open(f, encoding="utf-8") as h:
        return h.read()


def textos(volcado):
    return [x for n in ET.parse(volcado).iter("node") for x in (n.get("text"), n.get("content-desc")) if x]


def caja(volcado, nombre, paquete):
    for n in ET.parse(volcado).iter("node"):
        if n.get("package") == paquete and nombre in (n.get("text"), n.get("content-desc")):
            return [int(x) for x in re.findall(r"\d+", n.get("bounds"))]
    return None


def frase(clave):
    # De la propia rama y no copiada aquí: si cambia el texto de la bienvenida, esto cambia con él.
    return re.search(r"\b" + clave + r':\s*"([^"]+)"', leer("src/modules/01-i18n.js")).group(1)


def bienvenida(volcado):
    # El enlace para entrar con una cuenta solo se pinta sin sesión (Onboarding, `onCloud`): verlo es la prueba.
    t = textos(volcado)
    return all(any(frase(k) in x for x in t) for k in ("v4_ob_title1", "ob_haveacc"))


def lamina(nombre, paquete):
    from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageStat
    alto, aire, letra = 960, 16, ImageFont.truetype("DejaVuSans.ttf", 22)

    def a_lo_alto(im, h):
        return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)

    fijas = []
    for f, titulo in (("1-escritorio", "Escritorio"), ("2-cajon", "Cajón de aplicaciones"), ("3-bienvenida", "Bienvenida")):
        im = Image.open(f"capturas/{f}.png").convert("RGB")
        fijas.append((titulo, a_lo_alto(im, alto)))
        c = caja(f"textos/{f}.xml", nombre, paquete)
        if c:
            im.crop(c).save(f"capturas/{f}-icono.png")
            fijas.append(("El icono, ampliado", im.crop(c).resize((432, round(432 * (c[3] - c[1]) / (c[2] - c[0]))), Image.LANCZOS)))

    # Del vídeo se enseña lo que cambia respecto a lo último puesto; si no caben, se pide más cambio. Así
    # un fogonazo de un solo fotograma sale siempre y diez iguales no ocupan la lámina.
    fotos = sorted(glob.glob("capturas/arranque/*.png"))
    mini = [Image.open(f).convert("RGB").resize((90, 200)) for f in fotos]
    cambio = lambda a, b: sum(ImageStat.Stat(ImageChops.difference(a, b)).mean)
    umbral, elegidas = 0.5, []
    while not elegidas or len(elegidas) > 30:
        elegidas, umbral = [0], umbral * 1.25
        for i in range(1, len(fotos)):
            if cambio(mini[i], mini[elegidas[-1]]) > umbral:
                elegidas.append(i)
    tira = [(f"{int(os.path.basename(fotos[i])[:-4]) / 1000:.2f} s", a_lo_alto(Image.open(fotos[i]).convert("RGB"), 480)) for i in elegidas]

    ancho = max(sum(im.width + aire for _, im in fijas), 10 * (tira[0][1].width + aire)) + aire
    filas = [(fijas, alto)] + [(tira[i:i + 10], 480) for i in range(0, len(tira), 10)]
    hoja = Image.new("RGB", (ancho, sum(h + 34 + aire for _, h in filas) + aire), "#8a8f8c")
    pinta, y = ImageDraw.Draw(hoja), aire
    for fila, h in filas:
        x = aire
        for titulo, im in fila:
            pinta.text((x, y), titulo, font=letra, fill="black")
            hoja.paste(im, (x, y + 34))
            x += im.width + aire
        y += h + 34 + aire
    hoja.save("capturas/lamina.png")
    print(f"lamina.png: {hoja.width}x{hoja.height}, {len(tira)} de {len(fotos)} fotogramas del arranque")


def comprobar():
    fallos = []

    def exige(ok, txt):
        if not ok:
            fallos.append(txt)

    # 1. Ni claves ni secretos al alcance del trabajo, y la app compilada sin la dirección de ingest de nadie.
    exige(not os.path.exists("android/local.properties"), "hay un android/local.properties")
    exige(not re.search(r"\$\{\{[^}]*(secrets|github\.token)", leer(YML)), "el workflow usa secretos")
    secretos = sorted(v for v in os.environ if re.search(r"TOKEN|SECRET|PASSW|CREDENTIAL|_KEY$", v, re.I))
    exige(not secretos, "variables con nombre de secreto: " + ", ".join(secretos))
    config = glob.glob("android/app/build/generated/source/buildConfig/debug/**/BuildConfig.java", recursive=True)
    exige(len(config) == 1 and 'INGEST_URL = ""' in leer(config[0]), "la app no lleva vacía la dirección de ingest")

    # 2. Un emulador (nunca el móvil de alguien) y sin cuentas.
    adb = lambda *orden: subprocess.run(["adb", "shell", *orden], capture_output=True, text=True, check=True).stdout
    exige("1" in (adb("getprop", "ro.boot.qemu").strip(), adb("getprop", "ro.kernel.qemu").strip()), "no es un emulador")
    exige(set(re.findall(r"Accounts: (\d+)", adb("dumpsys", "account"))) == {"0"}, "no se puede asegurar que el Android no tenga cuentas")

    # 3. Lo que se lee en cada pantalla capturada. De lo que case se dice cuánto hay, nunca qué pone: el
    # registro de un repo público también lo lee cualquiera.
    pantallas = {}
    for p in ("1-escritorio", "2-cajon", "3-bienvenida", "4-arranque"):
        try:
            pantallas[p] = textos(f"textos/{p}.xml")
        except (OSError, ET.ParseError):
            pantallas[p] = []
        exige(pantallas[p], f"no se ha podido leer {p}")
    for p in ("3-bienvenida", "4-arranque"):
        exige(pantallas[p] and bienvenida(f"textos/{p}.xml"), f"{p} no es la bienvenida sin sesión")
    for forma, patron, inventado in FORMAS:
        exige(re.search(patron, inventado), f"el detector de {forma} no caza ni su ejemplo")
        n = sum(1 for t in pantallas.values() for x in t if re.search(patron, x))
        exige(n == 0, f"{n} textos con forma de {forma}")
    # Una imagen que nadie ha leído no sale: solo lo capturado arriba y lo que se monta con ello.
    for f in glob.glob("capturas/**", recursive=True):
        nombre = os.path.relpath(f, "capturas").replace(os.sep, "/")
        exige(os.path.isdir(f) or re.fullmatch(r"([1-3]-\w+(-icono)?|lamina)\.png|arranque\.mp4|arranque/\d+\.png", nombre), f"{nombre} no se ha leído")

    if fallos:
        sys.exit("::error::NO SE SUBE NADA: " + "; ".join(fallos))
    print(f"SIN DATOS REALES: sin local.properties, 0 secretos en el trabajo, ingest vacío; emulador recién creado con 0 cuentas; "
          f"{len(pantallas)} pantallas leídas ({sum(map(len, pantallas.values()))} textos): 0 importes, 0 correos, 0 IBAN; "
          f"la app, en la bienvenida y sin sesión.")


orden, resto = sys.argv[1], sys.argv[2:]
if orden == "caja":
    c = caja(*resto)
    if not c:
        sys.exit(1)
    print(*c)
elif orden == "bienvenida":
    sys.exit(0 if bienvenida(*resto) else 1)
elif orden == "textos":
    for x in textos(*resto):
        print(" ·", "[tapado]" if any(re.search(p, x) for _, p, _ in FORMAS) else x)
elif orden == "lamina":
    lamina(*resto)
elif orden == "comprobar":
    comprobar()
else:
    sys.exit("orden desconocida: " + orden)
