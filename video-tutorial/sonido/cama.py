"""Música y efectos del tutorial, sintetizados enteros: ni muestras ni música de terceros, sin licencias.

uso: uv run --with numpy --with scipy --with soundfile python cama.py TIEMPOS.json SALIDA.wav
TIEMPOS lo escribe sonido.mjs con los instantes del vídeo, en fotogramas (30 fps). 90 ppm: un pulso = 20 fotogramas.
"""
import json, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve

T_ = json.load(open(sys.argv[1], encoding="utf8"))
SR, FPS, TOTAL = 48000, 30, T_["total"]
rng = np.random.default_rng(7)
N, COLA = int(TOTAL / FPS * SR), SR * 4
salas = {n: np.zeros((N + COLA, 2)) for n in ("musica", "efectos", "envio_m", "envio_e")}
PULSO = 20

filtro = lambda x, tipo, f, orden=2: sosfilt(butter(orden, f, tipo, fs=SR, output="sos"), x, axis=0)
T = lambda d: np.arange(int(d * SR)) / SR
env = lambda t, at, ca: np.minimum(1, t / at) * np.exp(-np.maximum(0, t - at) / ca)
ruido = lambda n: rng.standard_normal(n)
midi = lambda m: 440 * 2 ** ((m - 69) / 12)


def poner(x, f, db=0.0, pan=0.0, a="efectos", sala=0.0):
    i = int(round(f / FPS * SR))
    if i < 0:
        x, i = x[-i:], 0
    if i >= N + COLA:
        return
    x = x[: N + COLA - i] * 10 ** (db / 20)
    if x.ndim == 1:
        x = np.stack([x * np.sqrt((1 - pan) / 2), x * np.sqrt((1 + pan) / 2)], 1) * 1.414
    salas[a][i : i + len(x)] += x
    if sala:
        salas["envio_m" if a == "musica" else "envio_e"][i : i + len(x)] += x * sala


# ── Instrumentos ──
def colchon(notas, dura, sube=0.5):
    t = T(dura); y = np.zeros((len(t), 2))
    for i, m in enumerate(notas):
        for lado in (0, 1):
            for d in (-0.06, 0.05):
                fr = midi(m + d * (1 if lado else -1))
                y[:, lado] += sum(np.sin(2 * np.pi * fr * h * t + rng.random() * 6) / h**1.9 for h in (1, 2, 3, 4)) * (1 + 0.14 * np.sin(2 * np.pi * (0.4 + 0.09 * i) * t + lado))
    v = np.minimum(1, t / sube) * np.minimum(1, (dura - t) / 0.45)
    return y * v[:, None] / len(notas) * 0.3


def pulsada(m, dura=1.1, brillo=1.0):
    """Cuerda pulsada suave: la figura que se repite."""
    t = T(dura); f = midi(m)
    x = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t / d) for k, a, d in ((1, 1, 0.34), (2, 0.45 * brillo, 0.17), (3, 0.2 * brillo, 0.09), (4.02, 0.1 * brillo, 0.05)))
    return x * np.minimum(1, t / 0.003) * 0.4


def bajo(m, dura):
    t = T(dura); f = midi(m)
    x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) * np.exp(-t / 0.2) + 0.12 * np.sin(6 * np.pi * f * t) * np.exp(-t / 0.1)
    return np.tanh(x * 1.2) * np.minimum(1, t / 0.008) * np.minimum(1, (dura - t) / 0.06) * 0.5


def bombo():
    t = T(0.4)
    return np.tanh(1.6 * np.sin(2 * np.pi * np.cumsum(46 + 95 * np.exp(-t / 0.02)) / SR) * env(t, 0.002, 0.12)) * 0.7


def caja():
    t = T(0.3)
    return filtro(ruido(len(t)), "bandpass", (1100, 5200)) * env(t, 0.001, 0.06) * 0.5 + np.sin(2 * np.pi * 190 * t) * env(t, 0.001, 0.03) * 0.3


def maraca(fuerte=1.0):
    t = T(0.08)
    return filtro(ruido(len(t)), "highpass", 7000) * env(t, 0.004, 0.016) * 0.35 * fuerte


# ── Efectos ──
def barrido(dura, f0, f1, ancho=0.8, pico=0.5):
    n = int(dura * SR); x = ruido(n); y = np.zeros(n)
    fc = f0 * (f1 / f0) ** np.linspace(0, 1, n); g = 2 * np.sin(np.pi * np.minimum(fc, SR / 7) / SR)
    b = l = 0.0
    for i in range(n):
        l += g[i] * b; h = x[i] - l - ancho * b; b += g[i] * h; y[i] = b
    v = np.linspace(0, 1, n)
    y *= np.where(v < pico, (v / pico) ** 2.0, ((1 - v) / (1 - pico)) ** 1.6)
    return y / np.abs(y).max() * 0.6


def toque():
    """Yema en el cristal: seco y corto."""
    t = T(0.09)
    return np.sin(2 * np.pi * np.cumsum(210 + 620 * np.exp(-t / 0.006)) / SR) * env(t, 0.0006, 0.013) * 0.8 + filtro(ruido(len(t)), "highpass", 3200) * np.exp(-t / 0.0022) * 0.22


def impacto():
    t = T(1.8); n = len(t)
    sub = np.sin(2 * np.pi * np.cumsum(38 + 92 * np.exp(-t / 0.05)) / SR) * env(t, 0.002, 0.42)
    return np.tanh(1.5 * sub + 0.4 * filtro(ruido(n), "lowpass", 2600) * env(t, 0.001, 0.05)) * 0.8


VUELTAS = {"sube": barrido(0.62, 320, 3400, 0.8, 0.62), "baja": barrido(0.62, 2900, 340, 0.8, 0.32), "movil": barrido(0.5, 420, 2100, 0.9, 0.5), "suave": barrido(0.34, 700, 2400, 1.0, 0.5)}
TOQUE, BOMBO, CAJA = toque(), bombo(), caja()

# ── Armonía: re menor, cálida; dos compases por acorde ──
ACORDES = [(38, (50, 57, 60, 65, 69)), (34, (46, 53, 57, 62, 65)), (41, (53, 57, 60, 64, 69)), (36, (48, 55, 60, 62, 67))]
FIGURA = (0, 2, 1, 3, 2, 4, 3, 1)
CAPAS = {  # qué suena en cada capítulo
    "inicio": "p", "instalar": "pfb", "cliente": "pfbrm", "entrenador": "pfbrmc", "nutricion": "pfbm", "leads": "pfbrmc", "ia": "pfbrma",
}
caps = T_["capitulos"]
for n, c in enumerate(caps[:-1]):
    ini = c["de"] + (14 if c["n"] else (0 if n == 0 else 4))
    fin = caps[n + 1]["de"] + (12 if caps[n + 1]["n"] else 4)
    capas, compas, f = CAPAS[c["id"]], 0, ini
    while f < fin:
        raiz, acorde = ACORDES[(compas // 2) % 4]
        queda = (fin - f) / FPS
        if compas % 2 == 0:
            poner(colchon(acorde[:4], min(2 * 4 * PULSO / FPS + 0.5, queda + 0.5), 0.5), f, -7, a="musica", sala=0.35)
        entra = compas >= (0 if n else 99)
        for k in range(8):  # corcheas
            g = f + k * PULSO / 2
            if g >= fin - 4:
                break
            if "f" in capas and (entra or n == 0):
                m = acorde[FIGURA[(k + (compas % 2) * 3) % 8]] + 12 + (12 if "a" in capas and k % 4 == 3 else 0)
                poner(pulsada(m, 1.1, 0.7 if k % 2 else 1.0), g, -15 - (2.5 if k % 2 else 0), 0.45 * np.sin(k * 1.9), "musica", 0.4)
            if "m" in capas and compas >= 1:
                poner(maraca(1.0 if k % 2 else 0.55), g, -13, 0.25, "musica", 0.05)
                poner(maraca(0.4), g + PULSO / 4, -15, 0.25, "musica")
            if "r" in capas and compas >= 1 and k in (0, 3, 4):
                poner(BOMBO, g, -9 if k != 3 else -13, a="musica")
            if "c" in capas and compas >= 1 and k in (2, 6):
                poner(CAJA, g, -15, 0.08, "musica", 0.25)
            if "b" in capas and k in (0, 3, 5):
                poner(bajo(raiz, 0.62 if k else 0.95), g, -11 if k == 0 else -14, a="musica")
        f += 4 * PULSO
        compas += 1

# El cierre va aparte: dos acordes que suben y, con el lema, re mayor abierto hasta el final.
ini, lema = caps[-1]["de"] + 4, T_["lema"]
mitad = (ini + lema) / 2
for de, a, notas in ((ini, mitad, ACORDES[1][1]), (mitad, lema, ACORDES[3][1]), (lema, TOTAL, (50, 57, 62, 66, 69))):
    poner(colchon(notas[:4], (a - de) / FPS + 0.5, 0.5), de, -7, a="musica", sala=0.35)
    poner(bajo(notas[0] - 12, 1.6), de, -11, a="musica")
    for k in range(int((a - de - 4) / (PULSO / 2)) + 1):
        poner(pulsada(notas[FIGURA[k % 8]] + 12, 1.1, 0.7 if k % 2 else 1.0), de + k * PULSO / 2, -15 - (2.5 if k % 2 else 0), 0.45 * np.sin(k * 1.9), "musica", 0.4)

# ── Portadillas, cambios de móvil y toques ──
for c in caps:
    if c["n"]:
        poner(VUELTAS["sube"], c["de"] - 5, -13, -0.3, sala=0.12); poner(impacto(), c["de"] + 12, -9, sala=0.18)
        poner(pulsada(74, 1.6), c["de"] + 13, -15, 0.2, sala=0.5); poner(VUELTAS["baja"], c["de"] + 34, -15, 0.35, sala=0.12)
poner(barrido(0.5, 3800, 300, 0.7, 0.2), 1, -10, sala=0.25); poner(impacto(), 9, -7, sala=0.3)
for m, d in ((62, 0), (69, 3), (74, 6)):
    poner(pulsada(m, 2.2), 14 + d, -13, (d - 3) / 8, sala=0.6)
for f in T_["relevos"]:
    poner(VUELTAS["movil"], f - 1, -17, sala=0.08)
for f in T_["fundidos"]:
    poner(VUELTAS["suave"], f - 3, -25)
for f, x in T_["toques"]:
    poner(TOQUE, f, -12, x)
for f, tipo in T_["avisos"]:
    for i, m in enumerate({"logro": (74, 79, 81, 86), "listo": (74, 81), "llega": (81, 86), "abre": (69, 74)}[tipo]):
        poner(pulsada(m + 0, 1.5), f + 3 * i, -13, -0.2 + 0.15 * i, sala=0.5)
ult = caps[-1]
for i, m in enumerate((62, 66, 69, 74, 78, 81)):  # al final la tercera pasa a mayor y la música se abre
    poner(pulsada(m, 3.0), T_["lema"] + 4 * i, -13, -0.4 + 0.16 * i, sala=0.7)


def reverbera(x, seg, corte):
    t = T(seg)
    ir = np.stack([filtro(ruido(len(t)), "lowpass", corte) for _ in range(2)], 1) * np.exp(-t / (seg / 5.5))[:, None]
    ir[: int(0.014 * SR)] = 0
    ir /= np.sqrt((ir**2).sum(0))
    return filtro(np.stack([fftconvolve(x[:, c], ir[:, c])[: len(x)] for c in (0, 1)], 1), "highpass", 160)


mus = salas["musica"] + reverbera(salas["envio_m"], 2.2, 4200)
efe = salas["efectos"] + reverbera(salas["envio_e"], 1.8, 6000)
# La música cede bajo la voz y respira en los huecos.
habla = np.zeros(N + COLA)
for a, b in T_["voz"]:
    habla[max(0, int((a - 4) / FPS * SR)) : int((b + 5) / FPS * SR)] = 1
k = int(0.22 * SR)
nucleo = np.hanning(2 * k + 1); nucleo /= nucleo.sum()
habla = fftconvolve(habla, nucleo, "same")
mus = filtro(mus, "highpass", 34) * 10 ** ((-9.0 * habla) / 20)[:, None]
hueco = filtro(filtro(mus, "highpass", 900), "lowpass", 3800)
mus -= hueco * (0.35 * habla)[:, None]  # deja sitio a las consonantes
fr = np.arange(N + COLA) / SR * FPS
mus *= np.interp(fr, [0, 10, TOTAL - 55, TOTAL - 6], [0, 1, 1, 0])[:, None]
mezcla = np.tanh((mus * 0.62 + efe * 0.72) * 1.1)[:N]
mezcla[-int(0.15 * SR):] *= np.linspace(1, 0, int(0.15 * SR))[:, None]
sf.write(sys.argv[2], mezcla * 0.8, SR, subtype="PCM_16")
print("cama lista:", f"{N / SR:.1f} s, pico {np.abs(mezcla * 0.8).max():.2f}")
